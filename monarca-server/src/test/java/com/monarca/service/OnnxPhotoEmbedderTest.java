package com.monarca.service;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;

import java.awt.Color;
import java.awt.image.BufferedImage;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.TimeoutException;

import static org.junit.jupiter.api.Assertions.*;

class OnnxPhotoEmbedderTest {
    @TempDir Path directory;

    private static BufferedImage solid(Color color, int w, int h) {
        BufferedImage image = new BufferedImage(w, h, BufferedImage.TYPE_INT_RGB);
        var g = image.createGraphics();
        g.setColor(color);
        g.fillRect(0, 0, w, h);
        g.dispose();
        return image;
    }

    private OnnxPhotoEmbedder testModel() throws Exception {
        // Tiny test model: the mean of each colour channel, as "image_embeds".
        for (String name : new String[]{"model.onnx", "preprocessor_config.json"}) {
            try (var in = getClass().getResourceAsStream("/photo-model/" + name)) {
                Files.copy(in, directory.resolve(name));
            }
        }
        return new OnnxPhotoEmbedder(true, directory.toString(), "", "", 1);
    }

    @Test
    void shutdownWaitsForActiveInferenceAndPreventsReload() throws Exception {
        var embedder = testModel();
        embedder.load();
        var started = new CountDownLatch(1);
        var release = new CountDownLatch(1);
        var image = new BufferedImage(12, 12, BufferedImage.TYPE_INT_RGB) {
            @Override
            public int getType() {
                started.countDown();
                try {
                    if (!release.await(5, TimeUnit.SECONDS)) throw new AssertionError("Image read timed out");
                } catch (InterruptedException e) {
                    throw new AssertionError(e);
                }
                return super.getType();
            }
        };
        try (var workers = Executors.newFixedThreadPool(2)) {
            var inference = workers.submit(() -> embedder.embed(image));
            assertTrue(started.await(5, TimeUnit.SECONDS));
            var shutdown = workers.submit(embedder::close);
            try {
                assertThrows(TimeoutException.class, () -> shutdown.get(150, TimeUnit.MILLISECONDS));
            } finally {
                release.countDown();
            }
            assertEquals(3, inference.get(5, TimeUnit.SECONDS).length);
            shutdown.get(5, TimeUnit.SECONDS);
        }
        embedder.load();
        assertFalse(embedder.ready());
        assertThrows(IllegalStateException.class, () -> embedder.embed(image));
    }

    @Test
    void loadsModelFromDirectoryAndReturnsUnitVectors() throws Exception {
        var embedder = testModel();
        assertFalse(embedder.ready());
        assertEquals("none", embedder.modelId());
        assertThrows(IllegalStateException.class, () -> embedder.embed(solid(Color.RED, 10, 10)));

        embedder.load();
        assertTrue(embedder.ready());
        assertTrue(embedder.modelId().endsWith("-4x4"));

        float[] red = embedder.embed(solid(Color.RED, 300, 200));
        assertEquals(3, red.length);
        assertEquals(1.0, red[0], 1e-4);
        assertEquals(0.0, red[1], 1e-4);

        float[] grey = embedder.embed(solid(new Color(128, 128, 128), 50, 90));
        double norm = Math.sqrt(grey[0] * grey[0] + grey[1] * grey[1] + grey[2] * grey[2]);
        assertEquals(1.0, norm, 1e-4);
        assertEquals(grey[0], grey[2], 1e-4);
        embedder.close();
    }

    @Test
    void missingModelFailsWithoutDownloadUrl() {
        var embedder = new OnnxPhotoEmbedder(true, directory.toString(), "", "", 1);
        assertThrows(java.io.IOException.class, embedder::load);
        assertFalse(embedder.ready());
    }

    @Test
    void readsClipAndSiglipPreprocessorConfigs() throws Exception {
        var mapper = new com.fasterxml.jackson.databind.ObjectMapper();
        var clip = OnnxPhotoEmbedder.Preprocess.from(mapper.readTree(
                "{\"do_center_crop\":true,\"crop_size\":{\"height\":224,\"width\":224},"
                        + "\"size\":{\"shortest_edge\":224},\"image_mean\":[0.48145466,0.4578275,0.40821073],"
                        + "\"image_std\":[0.26862954,0.26130258,0.27577711]}"));
        assertTrue(clip.centreCrop());
        assertEquals(224, clip.width());
        assertEquals(224, clip.shortestEdge());
        assertEquals(3 * 224 * 224, clip.apply(solid(Color.BLUE, 400, 500)).length);

        var siglip = OnnxPhotoEmbedder.Preprocess.from(mapper.readTree(
                "{\"do_resize\":true,\"size\":{\"height\":224,\"width\":224},"
                        + "\"image_mean\":[0.5,0.5,0.5],\"image_std\":[0.5,0.5,0.5]}"));
        assertFalse(siglip.centreCrop());
        float[] white = siglip.apply(solid(Color.WHITE, 30, 60));
        assertEquals(1.0f, white[0], 1e-4);
        assertEquals(1.0f, white[white.length - 1], 1e-4);
    }
}
