package com.monarca.service;

import ai.onnxruntime.NodeInfo;
import ai.onnxruntime.OnnxTensor;
import ai.onnxruntime.OrtEnvironment;
import ai.onnxruntime.OrtException;
import ai.onnxruntime.OrtSession;
import ai.onnxruntime.TensorInfo;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import jakarta.annotation.PreDestroy;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.context.event.EventListener;
import org.springframework.stereotype.Service;

import java.awt.Graphics2D;
import java.awt.RenderingHints;
import java.awt.image.BufferedImage;
import java.io.IOException;
import java.io.InputStream;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.FloatBuffer;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.StandardCopyOption;
import java.time.Duration;
import java.util.Map;
import java.util.concurrent.locks.ReentrantReadWriteLock;

/**
 * Image-embedding model (CLIP / SigLIP family, exported to ONNX) run on the server CPU.
 * The model and its preprocessor_config.json are downloaded once into the model directory
 * and loaded in the background, so the server starts at once; until then photo search
 * falls back to the colour matcher.
 */
@Service
public class OnnxPhotoEmbedder implements PhotoEmbedder {
    private static final Logger log = LoggerFactory.getLogger(OnnxPhotoEmbedder.class);
    private static final long MIN_MODEL_BYTES = 64; // an empty or HTML error page is never a model

    private final boolean enabled;
    private final Path directory;
    private final String modelUrl;
    private final String preprocessorUrl;
    private final int threads;

    // A native run can outlive shutdownNow() on the background indexer.
    // Hold the session until all in-flight calls have released their tensors.
    private final ReentrantReadWriteLock lifecycle = new ReentrantReadWriteLock();
    private volatile Loaded loaded;
    private volatile boolean closing;

    public OnnxPhotoEmbedder(
            @Value("${monarca.photo-search.model.enabled:true}") boolean enabled,
            @Value("${monarca.photo-search.model.directory:./data/photo-search-model}") String directory,
            @Value("${monarca.photo-search.model.url:}") String modelUrl,
            @Value("${monarca.photo-search.model.preprocessor-url:}") String preprocessorUrl,
            @Value("${monarca.photo-search.model.threads:2}") int threads) {
        this.enabled = enabled;
        this.directory = Path.of(directory).toAbsolutePath().normalize();
        this.modelUrl = modelUrl;
        this.preprocessorUrl = preprocessorUrl;
        this.threads = Math.max(1, threads);
    }

    @EventListener(ApplicationReadyEvent.class)
    void loadInBackground() {
        if (!enabled) {
            log.info("Photo search model disabled; using colour matching");
            return;
        }
        Thread.ofPlatform().daemon().name("photo-model-load").start(() -> {
            try {
                load();
            } catch (Exception e) {
                log.warn("Photo search model unavailable; using colour matching until the next restart", e);
            }
        });
    }

    /** Downloads the model if needed and loads it. Safe to call more than once. */
    public synchronized void load() throws IOException, OrtException {
        if (loaded != null || closing) return;
        Files.createDirectories(directory);
        Path model = directory.resolve("model.onnx");
        Path config = directory.resolve("preprocessor_config.json");
        download(modelUrl, model);
        download(preprocessorUrl, config);
        if (!Files.isRegularFile(model) || Files.size(model) < MIN_MODEL_BYTES) {
            throw new IOException("Missing photo search model at " + model);
        }
        Preprocess preprocess = Preprocess.from(Files.isRegularFile(config)
                ? new ObjectMapper().readTree(config.toFile()) : null);

        OrtEnvironment env = OrtEnvironment.getEnvironment();
        var options = new OrtSession.SessionOptions();
        options.setIntraOpNumThreads(threads);
        options.setInterOpNumThreads(1);
        options.setOptimizationLevel(OrtSession.SessionOptions.OptLevel.ALL_OPT);
        OrtSession session = env.createSession(model.toString(), options);
        String input = session.getInputNames().iterator().next();
        String output = pickOutput(session.getOutputInfo());
        String id = "onnx-" + Long.toHexString(Files.size(model)) + "-" + preprocess.width() + "x" + preprocess.height();
        lifecycle.writeLock().lock();
        try {
            if (closing) {
                session.close();
                return;
            }
            loaded = new Loaded(env, session, input, output, preprocess, id);
            log.info("Photo search model ready ({}, input {}, output {})", id, input, output);
        } finally {
            lifecycle.writeLock().unlock();
        }
    }

    private static String pickOutput(Map<String, NodeInfo> outputs) {
        for (String preferred : new String[]{"image_embeds", "pooler_output", "embeddings"}) {
            if (outputs.containsKey(preferred)) return preferred;
        }
        return outputs.keySet().iterator().next();
    }

    private void download(String url, Path target) throws IOException {
        if (Files.isRegularFile(target) || url == null || url.isBlank()) return;
        log.info("Downloading photo search model file {}", target.getFileName());
        HttpClient client = HttpClient.newBuilder()
                .followRedirects(HttpClient.Redirect.NORMAL)
                .connectTimeout(Duration.ofSeconds(30))
                .build();
        Path temp = Files.createTempFile(directory, "download-", ".tmp");
        try {
            HttpResponse<InputStream> response = client.send(
                    HttpRequest.newBuilder(URI.create(url)).timeout(Duration.ofMinutes(20)).GET().build(),
                    HttpResponse.BodyHandlers.ofInputStream());
            if (response.statusCode() != 200) {
                response.body().close();
                throw new IOException("HTTP " + response.statusCode() + " for " + target.getFileName());
            }
            try (InputStream body = response.body()) {
                Files.copy(body, temp, StandardCopyOption.REPLACE_EXISTING);
            }
            Files.move(temp, target, StandardCopyOption.ATOMIC_MOVE, StandardCopyOption.REPLACE_EXISTING);
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            throw new IOException("Interrupted while downloading " + target.getFileName(), e);
        } finally {
            Files.deleteIfExists(temp);
        }
    }

    @Override
    public boolean ready() {
        return loaded != null;
    }

    @Override
    public String modelId() {
        Loaded current = loaded;
        return current == null ? "none" : current.id();
    }

    @Override
    public float[] embed(BufferedImage image) {
        lifecycle.readLock().lock();
        try {
            Loaded current = loaded;
            if (current == null || closing) throw new IllegalStateException("Photo search model is not loaded");
            return run(current, image);
        } finally {
            lifecycle.readLock().unlock();
        }
    }

    private static float[] run(Loaded current, BufferedImage image) {
        Preprocess p = current.preprocess();
        float[] pixels = p.apply(image);
        try (OnnxTensor tensor = OnnxTensor.createTensor(
                current.env(), FloatBuffer.wrap(pixels), new long[]{1, 3, p.height(), p.width()});
             OrtSession.Result result = current.session().run(Map.of(current.input(), tensor))) {
            OnnxTensor out = (OnnxTensor) result.get(current.output()).orElseThrow();
            long[] shape = ((TensorInfo) out.getInfo()).getShape();
            FloatBuffer buffer = out.getFloatBuffer();
            int dim = (int) shape[shape.length - 1];
            float[] vector = new float[dim];
            buffer.get(vector, 0, dim); // first row; for [1, tokens, dim] the first (class) token
            return normalise(vector);
        } catch (OrtException e) {
            throw new IllegalStateException("Photo embedding failed", e);
        }
    }

    static float[] normalise(float[] vector) {
        double sum = 0;
        for (float v : vector) sum += v * v;
        double norm = Math.sqrt(sum);
        if (norm == 0) return vector;
        for (int i = 0; i < vector.length; i++) vector[i] = (float) (vector[i] / norm);
        return vector;
    }

    @PreDestroy
    void close() {
        closing = true;
        lifecycle.writeLock().lock();
        try {
            Loaded current = loaded;
            loaded = null;
            if (current != null) current.session().close();
        } catch (OrtException e) {
            log.warn("Unable to close photo model", e);
        } finally {
            lifecycle.writeLock().unlock();
        }
    }

    private record Loaded(OrtEnvironment env, OrtSession session, String input, String output,
                          Preprocess preprocess, String id) {}

    /** Mirrors the Hugging Face image processor: resize (+ centre crop for CLIP), scale, normalise. */
    record Preprocess(int width, int height, boolean centreCrop, int shortestEdge, float[] mean, float[] std) {
        static Preprocess from(JsonNode config) {
            float[] clipMean = {0.48145466f, 0.4578275f, 0.40821073f};
            float[] clipStd = {0.26862954f, 0.26130258f, 0.27577711f};
            if (config == null) return new Preprocess(224, 224, true, 224, clipMean, clipStd);
            float[] mean = floats(config.get("image_mean"), clipMean);
            float[] std = floats(config.get("image_std"), clipStd);
            boolean crop = config.path("do_center_crop").asBoolean(false);
            JsonNode size = config.get("size");
            int shortest = 224;
            int w = 224;
            int h = 224;
            if (size != null && size.isInt()) {
                shortest = w = h = size.asInt();
            } else if (size != null && size.has("shortest_edge")) {
                shortest = w = h = size.get("shortest_edge").asInt();
            } else if (size != null) {
                w = size.path("width").asInt(224);
                h = size.path("height").asInt(224);
            }
            JsonNode cropSize = config.get("crop_size");
            if (crop && cropSize != null) {
                if (cropSize.isInt()) {
                    w = h = cropSize.asInt();
                } else {
                    w = cropSize.path("width").asInt(w);
                    h = cropSize.path("height").asInt(h);
                }
            }
            return new Preprocess(w, h, crop, shortest, mean, std);
        }

        private static float[] floats(JsonNode node, float[] fallback) {
            if (node == null || !node.isArray() || node.size() != 3) return fallback;
            return new float[]{(float) node.get(0).asDouble(), (float) node.get(1).asDouble(), (float) node.get(2).asDouble()};
        }

        float[] apply(BufferedImage source) {
            BufferedImage resized;
            if (centreCrop) {
                double scale = (double) shortestEdge / Math.min(source.getWidth(), source.getHeight());
                int rw = Math.max(width, (int) Math.round(source.getWidth() * scale));
                int rh = Math.max(height, (int) Math.round(source.getHeight() * scale));
                BufferedImage big = resize(source, rw, rh);
                resized = big.getSubimage((rw - width) / 2, (rh - height) / 2, width, height);
            } else {
                resized = resize(source, width, height);
            }
            int plane = width * height;
            float[] out = new float[3 * plane];
            for (int y = 0; y < height; y++) {
                for (int x = 0; x < width; x++) {
                    int rgb = resized.getRGB(x, y);
                    int i = y * width + x;
                    out[i] = (((rgb >>> 16) & 0xff) / 255f - mean[0]) / std[0];
                    out[plane + i] = (((rgb >>> 8) & 0xff) / 255f - mean[1]) / std[1];
                    out[2 * plane + i] = ((rgb & 0xff) / 255f - mean[2]) / std[2];
                }
            }
            return out;
        }

        /** Halves the image in steps before the final bicubic pass, which keeps detail like a real resampler. */
        static BufferedImage resize(BufferedImage source, int width, int height) {
            BufferedImage current = toRgb(source);
            int w = current.getWidth();
            int h = current.getHeight();
            while (w / 2 >= width && h / 2 >= height) {
                w /= 2;
                h /= 2;
                current = draw(current, w, h);
            }
            return draw(current, width, height);
        }

        private static BufferedImage toRgb(BufferedImage source) {
            if (source.getType() == BufferedImage.TYPE_INT_RGB) return source;
            return draw(source, source.getWidth(), source.getHeight());
        }

        private static BufferedImage draw(BufferedImage source, int width, int height) {
            BufferedImage target = new BufferedImage(width, height, BufferedImage.TYPE_INT_RGB);
            Graphics2D g = target.createGraphics();
            try {
                g.setColor(java.awt.Color.WHITE); // transparent PNGs land on white, like catalogue photos
                g.fillRect(0, 0, width, height);
                g.setRenderingHint(RenderingHints.KEY_INTERPOLATION, RenderingHints.VALUE_INTERPOLATION_BICUBIC);
                g.setRenderingHint(RenderingHints.KEY_RENDERING, RenderingHints.VALUE_RENDER_QUALITY);
                g.drawImage(source, 0, 0, width, height, null);
            } finally {
                g.dispose();
            }
            return target;
        }
    }
}
