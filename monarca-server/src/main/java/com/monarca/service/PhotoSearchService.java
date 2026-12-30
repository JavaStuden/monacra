package com.monarca.service;

import com.monarca.dto.PublicProductResponse;
import com.monarca.entity.Product;
import jakarta.annotation.PreDestroy;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.context.event.EventListener;
import org.springframework.stereotype.Service;
import org.springframework.web.multipart.MultipartFile;

import javax.imageio.ImageIO;
import javax.imageio.ImageReadParam;
import javax.imageio.ImageReader;
import javax.imageio.stream.MemoryCacheImageInputStream;
import java.awt.Graphics2D;
import java.awt.RenderingHints;
import java.awt.image.BufferedImage;
import java.io.IOException;
import java.io.DataInputStream;
import java.io.DataOutputStream;
import java.io.BufferedInputStream;
import java.io.BufferedOutputStream;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.StandardCopyOption;
import java.util.Comparator;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;

@Service
public class PhotoSearchService {
    private static final Logger log = LoggerFactory.getLogger(PhotoSearchService.class);
    private static final long MAX_BYTES = 5 * 1024 * 1024;
    private static final int MAX_INPUT_SIDE = 6000;
    private static final long MAX_PIXELS = 20_000_000;
    private static final int GRID = 12;
    private static final int HISTOGRAM_BINS = 8;
    private static final Set<String> GENDERS = Set.of("women", "men");

    private final ProductService products;
    private final ProductImageStorage images;
    private final Map<String, CachedFeature> featureCache = new ConcurrentHashMap<>();
    private final java.util.concurrent.ScheduledExecutorService indexer =
            Executors.newSingleThreadScheduledExecutor(Thread.ofPlatform().daemon().name("photo-index").factory());

    public PhotoSearchService(ProductService products, ProductImageStorage images) {
        this.products = products;
        this.images = images;
    }

    @EventListener(ApplicationReadyEvent.class)
    void startIndexing() {
        indexer.scheduleWithFixedDelay(() -> {
            try {
                warmIndex();
            } catch (Exception e) {
                log.warn("Unable to refresh catalogue photo index", e);
            }
        }, 0, 5, TimeUnit.MINUTES);
    }

    @PreDestroy
    void stopIndexing() {
        indexer.shutdownNow();
    }

    void warmIndex() {
        List<String> covers = products.getAll().stream().map(Product::getImageUrls)
                .filter(urls -> !urls.isEmpty()).map(List::getFirst)
                .filter(url -> url.startsWith(ProductImageStorage.URL_PREFIX)).distinct().toList();
        featureCache.keySet().retainAll(Set.copyOf(covers));
        int before = featureCache.size();
        for (String url : covers) {
            if (Thread.currentThread().isInterrupted()) return;
            featureForStoredImage(url, true);
        }
        if (before != featureCache.size()) {
            log.info("Catalogue photo index ready: {} of {} covers", featureCache.size(), covers.size());
        }
    }

    public List<PublicProductResponse> search(MultipartFile upload, String gender, int limit) {
        if (gender == null || !GENDERS.contains(gender)) {
            throw new IllegalArgumentException("INVALID_PRODUCT_GENDER");
        }
        if (limit < 1 || limit > 12) {
            throw new IllegalArgumentException("INVALID_PHOTO_SEARCH_LIMIT");
        }

        ImageFeature query = feature(upload);
        Map<Long, Match> bestByProduct = new HashMap<>();
        // A cold start or bulk import must not make a request decode the entire shop.
        long deadline = System.nanoTime() + TimeUnit.SECONDS.toNanos(2);
        for (Product product : products.getAll()) {
            String audience = product.getGender() == null ? "women" : product.getGender();
            if (!gender.equals(audience) && !"unisex".equals(audience)) continue;
            List<String> urls = product.getImageUrls();
            if (urls.isEmpty()) continue;
            ImageFeature candidate = featureForStoredImage(urls.getFirst(), System.nanoTime() < deadline);
            if (candidate == null) continue;
            bestByProduct.put(product.getId(), new Match(product, distance(query, candidate)));
        }

        Map<Long, Long> sales = products.paidSalesCounts();
        return bestByProduct.values().stream()
                .sorted(Comparator.comparingDouble(Match::distance)
                        .thenComparing(match -> match.product().getId()))
                .limit(limit)
                .map(match -> PublicProductResponse.from(
                        match.product(),
                        sales.getOrDefault(match.product().getId(), 0L)))
                .toList();
    }

    private ImageFeature feature(MultipartFile upload) {
        if (upload == null || upload.isEmpty() || upload.getSize() > MAX_BYTES) {
            throw new IllegalArgumentException("Choose a JPG or PNG image up to 5 MB.");
        }
        try (var input = new MemoryCacheImageInputStream(upload.getInputStream())) {
            var readers = ImageIO.getImageReaders(input);
            if (!readers.hasNext()) {
                throw new IllegalArgumentException("Choose a valid JPG or PNG image.");
            }
            ImageReader reader = readers.next();
            try {
                String format = reader.getFormatName().toLowerCase(Locale.ROOT);
                if (!"jpeg".equals(format) && !"png".equals(format)) {
                    throw new IllegalArgumentException("Choose a valid JPG or PNG image.");
                }
                reader.setInput(input, true, true);
                int width = reader.getWidth(0);
                int height = reader.getHeight(0);
                validateDimensions(width, height);
                ImageReadParam params = reader.getDefaultReadParam();
                int sample = Math.max(1, Math.ceilDiv(Math.max(width, height), 320));
                params.setSourceSubsampling(sample, sample, 0, 0);
                return feature(reader.read(0, params), width, height);
            } finally {
                reader.dispose();
            }
        } catch (IllegalArgumentException ex) {
            throw ex;
        } catch (IOException | IndexOutOfBoundsException ex) {
            throw new IllegalArgumentException("Choose a valid JPG or PNG image.", ex);
        }
    }

    private ImageFeature featureForStoredImage(String url, boolean allowDecode) {
        if (url == null || !url.startsWith(ProductImageStorage.URL_PREFIX)) return null;
        String filename = url.substring(ProductImageStorage.URL_PREFIX.length());
        Path path = images.find(filename);
        if (path == null) return null;
        try {
            long size = Files.size(path);
            long modified = Files.getLastModifiedTime(path).toMillis();
            CachedFeature cached = featureCache.get(url);
            if (cached != null && cached.size() == size && cached.modified() == modified) {
                return cached.feature();
            }
            Path disk = images.cacheDirectory().resolve(filename + ".features");
            ImageFeature feature = readFeature(disk, size, modified);
            if (feature == null) {
                if (!allowDecode) return null;
                feature = feature(path);
                saveFeature(disk, size, modified, feature);
            }
            featureCache.put(url, new CachedFeature(size, modified, feature));
            return feature;
        } catch (IOException | IllegalArgumentException | IndexOutOfBoundsException ex) {
            return null;
        }
    }

    // Only catalogue covers are persisted. Queries never enter this cache.
    private static ImageFeature readFeature(Path file, long size, long modified) {
        if (!Files.isRegularFile(file)) return null;
        try (var input = new DataInputStream(new BufferedInputStream(Files.newInputStream(file)))) {
            if (input.readLong() != size || input.readLong() != modified) return null;
            double aspect = input.readDouble();
            if (!Double.isFinite(aspect)) return null;
            var grid = new double[GRID * GRID * 3];
            var histogram = new double[HISTOGRAM_BINS * 3];
            for (int i = 0; i < grid.length; i++) {
                int value = input.readUnsignedByte();
                grid[i] = value / 255.0;
                histogram[(i % 3) * HISTOGRAM_BINS + value * HISTOGRAM_BINS / 256]++;
            }
            for (int i = 0; i < histogram.length; i++) histogram[i] /= GRID * GRID;
            return new ImageFeature(aspect, grid, histogram);
        } catch (IOException e) {
            return null;
        }
    }

    private static void saveFeature(Path file, long size, long modified, ImageFeature feature) {
        try {
            Files.createDirectories(file.getParent());
            Path temp = Files.createTempFile(file.getParent(), "index-", ".tmp");
            try {
                try (var out = new DataOutputStream(new BufferedOutputStream(Files.newOutputStream(temp)))) {
                    out.writeLong(size);
                    out.writeLong(modified);
                    out.writeDouble(feature.aspect());
                    for (double value : feature.grid()) out.writeByte((int) Math.round(value * 255));
                }
                Files.move(temp, file, StandardCopyOption.ATOMIC_MOVE, StandardCopyOption.REPLACE_EXISTING);
            } finally {
                Files.deleteIfExists(temp);
            }
        } catch (IOException e) {
            log.debug("Using in-memory catalogue photo index", e);
        }
    }

    private static ImageFeature feature(Path path) throws IOException {
        try (var input = ImageIO.createImageInputStream(path.toFile())) {
            if (input == null) throw new IOException("Unable to open image");
            var readers = ImageIO.getImageReaders(input);
            if (!readers.hasNext()) throw new IOException("Unsupported image");
            ImageReader reader = readers.next();
            try {
                reader.setInput(input, true, true);
                int width = reader.getWidth(0);
                int height = reader.getHeight(0);
                validateDimensions(width, height);
                ImageReadParam params = reader.getDefaultReadParam();
                int sample = Math.max(1, Math.ceilDiv(Math.max(width, height), 320));
                params.setSourceSubsampling(sample, sample, 0, 0);
                return feature(reader.read(0, params), width, height);
            } finally {
                reader.dispose();
            }
        }
    }

    private static void validateDimensions(int width, int height) {
        if (width < 1 || height < 1
                || Math.max(width, height) > MAX_INPUT_SIDE
                || (long) width * height > MAX_PIXELS) {
            throw new IllegalArgumentException(
                    "Image dimensions are too large (maximum 6,000 px per side and 20 megapixels).");
        }
    }

    private static ImageFeature feature(BufferedImage source, int originalWidth, int originalHeight) {
        BufferedImage scaled = new BufferedImage(GRID, GRID, BufferedImage.TYPE_INT_RGB);
        Graphics2D graphics = scaled.createGraphics();
        try {
            graphics.setRenderingHint(
                    RenderingHints.KEY_INTERPOLATION,
                    RenderingHints.VALUE_INTERPOLATION_BILINEAR);
            graphics.drawImage(source, 0, 0, GRID, GRID, null);
        } finally {
            graphics.dispose();
        }

        double[] grid = new double[GRID * GRID * 3];
        double[] histogram = new double[HISTOGRAM_BINS * 3];
        int position = 0;
        for (int y = 0; y < GRID; y++) {
            for (int x = 0; x < GRID; x++) {
                int rgb = scaled.getRGB(x, y);
                int r = (rgb >>> 16) & 0xff;
                int g = (rgb >>> 8) & 0xff;
                int b = rgb & 0xff;
                grid[position++] = r / 255.0;
                grid[position++] = g / 255.0;
                grid[position++] = b / 255.0;
                histogram[r * HISTOGRAM_BINS / 256]++;
                histogram[HISTOGRAM_BINS + g * HISTOGRAM_BINS / 256]++;
                histogram[HISTOGRAM_BINS * 2 + b * HISTOGRAM_BINS / 256]++;
            }
        }
        double pixels = GRID * GRID;
        for (int i = 0; i < histogram.length; i++) histogram[i] /= pixels;
        double aspect = Math.log((double) originalWidth / originalHeight);
        return new ImageFeature(aspect, grid, histogram);
    }

    private static double distance(ImageFeature left, ImageFeature right) {
        double grid = squaredDistance(left.grid(), right.grid()) / left.grid().length;
        double histogram = squaredDistance(left.histogram(), right.histogram()) / left.histogram().length;
        double aspect = Math.min(1.5, Math.abs(left.aspect() - right.aspect()));
        return grid * 0.58 + histogram * 0.30 + aspect * 0.12;
    }

    private static double squaredDistance(double[] left, double[] right) {
        double sum = 0;
        for (int i = 0; i < left.length; i++) {
            double delta = left[i] - right[i];
            sum += delta * delta;
        }
        return sum;
    }

    private record ImageFeature(double aspect, double[] grid, double[] histogram) {}
    private record CachedFeature(long size, long modified, ImageFeature feature) {}
    private record Match(Product product, double distance) {}
}
