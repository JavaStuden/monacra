package com.monarca.service;

import com.monarca.dto.PublicProductResponse;
import com.monarca.entity.Product;
import jakarta.annotation.PreDestroy;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.context.event.EventListener;
import org.springframework.stereotype.Service;
import org.springframework.web.multipart.MultipartFile;

import javax.imageio.ImageIO;
import javax.imageio.ImageReadParam;
import javax.imageio.ImageReader;
import javax.imageio.stream.ImageInputStream;
import javax.imageio.stream.MemoryCacheImageInputStream;
import java.awt.Graphics2D;
import java.awt.RenderingHints;
import java.awt.image.BufferedImage;
import java.io.BufferedInputStream;
import java.io.BufferedOutputStream;
import java.io.DataInputStream;
import java.io.DataOutputStream;
import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.StandardCopyOption;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;

/**
 * Photo search. With the embedding model loaded, every catalogue photo (not only the cover)
 * is turned into a vector that captures the kind of garment, its cut and colour, and the
 * customer's photo is compared with all of them; the product's best photo decides its rank.
 * Until the model is ready, or if it cannot be loaded, the colour-layout matcher answers.
 */
@Service
public class PhotoSearchService {
    private static final Logger log = LoggerFactory.getLogger(PhotoSearchService.class);
    private static final long MAX_BYTES = 5 * 1024 * 1024;
    private static final int MAX_INPUT_SIDE = 6000;
    private static final long MAX_PIXELS = 20_000_000;
    private static final int DECODE_SIDE = 640;
    private static final int GRID = 12;
    private static final int HISTOGRAM_BINS = 8;
    private static final Set<String> GENDERS = Set.of("women", "men");
    /** Share of the matching covers that must have vectors before the model answers searches. */
    private static final double MIN_COVERAGE = 0.6;

    private final ProductService products;
    private final ProductImageStorage images;
    private final PhotoEmbedder embedder;
    private final Map<String, CachedFeature> featureCache = new ConcurrentHashMap<>();
    private final Map<String, CachedVector> vectorCache = new ConcurrentHashMap<>();
    private final java.util.concurrent.ScheduledExecutorService indexer =
            Executors.newSingleThreadScheduledExecutor(Thread.ofPlatform().daemon().name("photo-index").factory());

    public PhotoSearchService(ProductService products, ProductImageStorage images) {
        this(products, images, PhotoEmbedder.DISABLED);
    }

    @Autowired
    public PhotoSearchService(ProductService products, ProductImageStorage images, PhotoEmbedder embedder) {
        this.products = products;
        this.images = images;
        this.embedder = embedder;
    }

    @EventListener(ApplicationReadyEvent.class)
    void startIndexing() {
        indexer.scheduleWithFixedDelay(() -> {
            try {
                warmIndex();
            } catch (Exception e) {
                log.warn("Unable to refresh catalogue photo index", e);
            }
        }, 0, 2, TimeUnit.MINUTES);
    }

    @PreDestroy
    void stopIndexing() {
        indexer.shutdownNow();
    }

    void warmIndex() {
        List<Product> all = products.getAll();
        List<String> covers = all.stream().map(Product::getImageUrls)
                .filter(urls -> !urls.isEmpty()).map(List::getFirst)
                .filter(url -> url.startsWith(ProductImageStorage.URL_PREFIX)).distinct().toList();
        featureCache.keySet().retainAll(Set.copyOf(covers));
        int before = featureCache.size();
        for (String url : covers) {
            if (Thread.currentThread().isInterrupted()) return;
            featureForStoredImage(url, true);
        }
        if (before != featureCache.size()) {
            log.info("Catalogue colour index ready: {} of {} covers", featureCache.size(), covers.size());
        }
        if (!embedder.ready()) return;

        // Covers first, so search switches to the model as early as possible; then every other photo.
        List<String> photos = new ArrayList<>(covers);
        Set<String> seen = new HashSet<>(covers);
        for (Product product : all) {
            for (String url : product.getImageUrls()) {
                if (url.startsWith(ProductImageStorage.URL_PREFIX) && seen.add(url)) photos.add(url);
            }
        }
        vectorCache.keySet().retainAll(seen);
        int vectorsBefore = vectorCache.size();
        long started = System.nanoTime();
        for (String url : photos) {
            if (Thread.currentThread().isInterrupted()) return;
            vectorForStoredImage(url, true);
        }
        if (vectorsBefore != vectorCache.size()) {
            log.info("Catalogue photo vectors ready: {} of {} photos ({} s)", vectorCache.size(), photos.size(),
                    TimeUnit.NANOSECONDS.toSeconds(System.nanoTime() - started));
        }
    }

    public List<PublicProductResponse> search(MultipartFile upload, String gender, int limit) {
        return search(upload, gender, limit, null);
    }

    /**
     * @param crop optional region of the photo the customer marked, as fractions of its width and height
     *             {x, y, width, height}; ignored if malformed.
     */
    public List<PublicProductResponse> search(MultipartFile upload, String gender, int limit, double[] crop) {
        if (gender == null || !GENDERS.contains(gender)) {
            throw new IllegalArgumentException("INVALID_PRODUCT_GENDER");
        }
        if (limit < 1 || limit > 12) {
            throw new IllegalArgumentException("INVALID_PHOTO_SEARCH_LIMIT");
        }
        Decoded query = decode(upload);
        BufferedImage marked = crop(query.image(), crop);
        List<Product> audience = products.getAll().stream().filter(product -> {
            String g = product.getGender() == null ? "women" : product.getGender();
            return (gender.equals(g) || "unisex".equals(g)) && !product.getImageUrls().isEmpty();
        }).toList();

        List<Match> ranked = embedder.ready() && coverage(audience) >= MIN_COVERAGE
                ? byModel(marked, audience)
                : byColour(feature(marked, query.width(), query.height()), audience);

        Map<Long, Long> sales = products.paidSalesCounts();
        return ranked.stream()
                .sorted(Comparator.comparingDouble(Match::distance)
                        .thenComparing(match -> -sales.getOrDefault(match.product().getId(), 0L))
                        .thenComparing(match -> match.product().getId()))
                .limit(limit)
                .map(match -> PublicProductResponse.from(
                        match.product(),
                        sales.getOrDefault(match.product().getId(), 0L)))
                .toList();
    }

    private double coverage(List<Product> audience) {
        if (audience.isEmpty()) return 1;
        long indexed = audience.stream()
                .filter(product -> vectorForStoredImage(product.getImageUrls().getFirst(), false) != null)
                .count();
        return (double) indexed / audience.size();
    }

    private List<Match> byModel(BufferedImage query, List<Product> audience) {
        // Several views of the customer's photo: as taken, squared without cutting anything off,
        // and the middle of the frame, where the garment usually is. The closest view wins.
        List<float[]> views = new ArrayList<>();
        views.add(embedder.embed(query));
        views.add(embedder.embed(padToSquare(query)));
        views.add(embedder.embed(centre(query, 0.7)));
        List<Match> matches = new ArrayList<>();
        for (Product product : audience) {
            double best = -2;
            for (String url : product.getImageUrls()) {
                float[] vector = vectorForStoredImage(url, false);
                if (vector == null) continue;
                for (float[] view : views) best = Math.max(best, dot(view, vector));
            }
            if (best > -2) matches.add(new Match(product, 1 - best));
        }
        return matches;
    }

    private List<Match> byColour(ImageFeature query, List<Product> audience) {
        Map<Long, Match> bestByProduct = new HashMap<>();
        // A cold start or bulk import must not make a request decode the entire shop.
        long deadline = System.nanoTime() + TimeUnit.SECONDS.toNanos(2);
        for (Product product : audience) {
            ImageFeature candidate = featureForStoredImage(product.getImageUrls().getFirst(), System.nanoTime() < deadline);
            if (candidate == null) continue;
            bestByProduct.put(product.getId(), new Match(product, distance(query, candidate)));
        }
        return new ArrayList<>(bestByProduct.values());
    }

    private static double dot(float[] a, float[] b) {
        if (a.length != b.length) return -2;
        double sum = 0;
        for (int i = 0; i < a.length; i++) sum += a[i] * b[i];
        return sum;
    }

    // ---------- model vectors ----------

    private float[] vectorForStoredImage(String url, boolean allowEmbed) {
        if (url == null || !url.startsWith(ProductImageStorage.URL_PREFIX)) return null;
        String model = embedder.modelId();
        CachedVector cached = vectorCache.get(url);
        if (cached != null && cached.model().equals(model)) return cached.vector();
        if (!allowEmbed && cached == null && !embedder.ready()) return null;
        String filename = url.substring(ProductImageStorage.URL_PREFIX.length());
        Path path = images.find(filename);
        if (path == null) return null;
        try {
            long size = Files.size(path);
            long modified = Files.getLastModifiedTime(path).toMillis();
            Path disk = images.cacheDirectory().resolve(filename + ".vec");
            float[] vector = readVector(disk, model, size, modified);
            if (vector == null) {
                if (!allowEmbed || !embedder.ready()) return null;
                Decoded decoded = decode(path);
                vector = embedder.embed(decoded.image());
                saveVector(disk, model, size, modified, vector);
            }
            vectorCache.put(url, new CachedVector(model, vector));
            return vector;
        } catch (IOException | RuntimeException ex) {
            return null;
        }
    }

    private static float[] readVector(Path file, String model, long size, long modified) {
        if (!Files.isRegularFile(file)) return null;
        try (var input = new DataInputStream(new BufferedInputStream(Files.newInputStream(file)))) {
            if (!input.readUTF().equals(model) || input.readLong() != size || input.readLong() != modified) return null;
            int dim = input.readInt();
            if (dim < 1 || dim > 8192) return null;
            float[] vector = new float[dim];
            for (int i = 0; i < dim; i++) vector[i] = input.readFloat();
            return vector;
        } catch (IOException e) {
            return null;
        }
    }

    private static void saveVector(Path file, String model, long size, long modified, float[] vector) {
        try {
            Files.createDirectories(file.getParent());
            Path temp = Files.createTempFile(file.getParent(), "vec-", ".tmp");
            try {
                try (var out = new DataOutputStream(new BufferedOutputStream(Files.newOutputStream(temp)))) {
                    out.writeUTF(model);
                    out.writeLong(size);
                    out.writeLong(modified);
                    out.writeInt(vector.length);
                    for (float v : vector) out.writeFloat(v);
                }
                Files.move(temp, file, StandardCopyOption.ATOMIC_MOVE, StandardCopyOption.REPLACE_EXISTING);
            } finally {
                Files.deleteIfExists(temp);
            }
        } catch (IOException e) {
            log.debug("Keeping photo vector in memory only", e);
        }
    }

    // ---------- decoding and views ----------

    private record Decoded(BufferedImage image, int width, int height) {}

    private Decoded decode(MultipartFile upload) {
        if (upload == null || upload.isEmpty() || upload.getSize() > MAX_BYTES) {
            throw new IllegalArgumentException("Choose a JPG or PNG image up to 5 MB.");
        }
        try (var input = new MemoryCacheImageInputStream(upload.getInputStream())) {
            return decode(input, true);
        } catch (IllegalArgumentException ex) {
            throw ex;
        } catch (IOException | IndexOutOfBoundsException ex) {
            throw new IllegalArgumentException("Choose a valid JPG or PNG image.", ex);
        }
    }

    private static Decoded decode(Path path) throws IOException {
        try (var input = ImageIO.createImageInputStream(path.toFile())) {
            if (input == null) throw new IOException("Unable to open image");
            return decode(input, false);
        }
    }

    private static Decoded decode(ImageInputStream input, boolean customerUpload) throws IOException {
        var readers = ImageIO.getImageReaders(input);
        if (!readers.hasNext()) {
            if (customerUpload) throw new IllegalArgumentException("Choose a valid JPG or PNG image.");
            throw new IOException("Unsupported image");
        }
        ImageReader reader = readers.next();
        try {
            String format = reader.getFormatName().toLowerCase(Locale.ROOT);
            if (customerUpload && !"jpeg".equals(format) && !"png".equals(format)) {
                throw new IllegalArgumentException("Choose a valid JPG or PNG image.");
            }
            reader.setInput(input, true, true);
            int width = reader.getWidth(0);
            int height = reader.getHeight(0);
            validateDimensions(width, height);
            ImageReadParam params = reader.getDefaultReadParam();
            int sample = Math.max(1, Math.max(width, height) / DECODE_SIDE);
            params.setSourceSubsampling(sample, sample, 0, 0);
            return new Decoded(reader.read(0, params), width, height);
        } finally {
            reader.dispose();
        }
    }

    static BufferedImage crop(BufferedImage image, double[] crop) {
        if (crop == null || crop.length != 4) return image;
        double x = crop[0], y = crop[1], w = crop[2], h = crop[3];
        if (!(x >= 0 && y >= 0 && w > 0.05 && h > 0.05 && x + w <= 1.0001 && y + h <= 1.0001)) return image;
        int px = (int) Math.floor(x * image.getWidth());
        int py = (int) Math.floor(y * image.getHeight());
        int pw = Math.max(8, Math.min(image.getWidth() - px, (int) Math.round(w * image.getWidth())));
        int ph = Math.max(8, Math.min(image.getHeight() - py, (int) Math.round(h * image.getHeight())));
        if (px + pw > image.getWidth() || py + ph > image.getHeight()) return image;
        return image.getSubimage(px, py, pw, ph);
    }

    private static BufferedImage centre(BufferedImage image, double share) {
        int w = Math.max(8, (int) Math.round(image.getWidth() * share));
        int h = Math.max(8, (int) Math.round(image.getHeight() * share));
        return image.getSubimage((image.getWidth() - w) / 2, (image.getHeight() - h) / 2, w, h);
    }

    private static BufferedImage padToSquare(BufferedImage image) {
        int side = Math.max(image.getWidth(), image.getHeight());
        BufferedImage square = new BufferedImage(side, side, BufferedImage.TYPE_INT_RGB);
        Graphics2D g = square.createGraphics();
        try {
            g.setColor(java.awt.Color.WHITE);
            g.fillRect(0, 0, side, side);
            g.drawImage(image, (side - image.getWidth()) / 2, (side - image.getHeight()) / 2, null);
        } finally {
            g.dispose();
        }
        return square;
    }

    // ---------- colour fallback (catalogue covers only) ----------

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
                Decoded decoded = decode(path);
                feature = feature(decoded.image(), decoded.width(), decoded.height());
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
    private record CachedVector(String model, float[] vector) {}
    private record Match(Product product, double distance) {}
}
