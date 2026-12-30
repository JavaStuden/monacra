package com.monarca.service;

import com.monarca.entity.Product;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import org.springframework.mock.web.MockMultipartFile;

import javax.imageio.ImageIO;
import java.awt.Color;
import java.awt.image.BufferedImage;
import java.io.ByteArrayOutputStream;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

class PhotoSearchServiceTest {
    @TempDir Path directory;

    private byte[] image(Color color, String format) throws Exception {
        BufferedImage image = new BufferedImage(40, 30, BufferedImage.TYPE_INT_RGB);
        var graphics = image.createGraphics();
        graphics.setColor(color);
        graphics.fillRect(0, 0, 40, 30);
        graphics.dispose();
        var out = new ByteArrayOutputStream();
        ImageIO.write(image, format, out);
        return out.toByteArray();
    }

    private Product product(long id, String gender, String imageUrl) {
        Product product = new Product();
        product.setId(id);
        product.setName("P" + id);
        product.setGender(gender);
        product.setPrice(java.math.BigDecimal.TEN);
        product.setStock(1);
        product.setFulfillmentSource("iraq");
        product.replaceImages(List.of(imageUrl));
        return product;
    }

    @Test
    void validatesUploadGenderAndLimit() throws Exception {
        ProductService products = mock(ProductService.class);
        PhotoSearchService search = new PhotoSearchService(
                products,
                new ProductImageStorage(directory.toString()));
        assertThrows(
                IllegalArgumentException.class,
                () -> search.search(new MockMultipartFile("image", new byte[0]), "women", 8));

        var valid = new MockMultipartFile(
                "image",
                "photo.png",
                "image/png",
                image(Color.RED, "png"));
        assertEquals(
                "INVALID_PRODUCT_GENDER",
                assertThrows(
                        IllegalArgumentException.class,
                        () -> search.search(valid, "all", 8)).getMessage());
        assertEquals(
                "INVALID_PHOTO_SEARCH_LIMIT",
                assertThrows(
                        IllegalArgumentException.class,
                        () -> search.search(valid, "women", 13)).getMessage());

        var text = new MockMultipartFile(
                "image",
                "x.txt",
                "text/plain",
                "hello".getBytes());
        assertTrue(assertThrows(
                IllegalArgumentException.class,
                () -> search.search(text, "women", 8))
                .getMessage()
                .contains("valid JPG or PNG"));
    }

    @Test
    void thumbnailIsReusedWithoutModifyingTheOriginalAndRemovedWithIt() throws Exception {
        var storage = new ProductImageStorage(directory.toString());
        var large = new BufferedImage(1200, 900, BufferedImage.TYPE_INT_RGB);
        var random = new java.util.Random(42);
        for (int y = 0; y < large.getHeight(); y++) {
            for (int x = 0; x < large.getWidth(); x++) large.setRGB(x, y, random.nextInt());
        }
        var out = new ByteArrayOutputStream();
        ImageIO.write(large, "jpg", out);
        String url = storage.store(new MockMultipartFile("image", "cover.jpg", "image/jpeg", out.toByteArray()));
        String name = url.substring(ProductImageStorage.URL_PREFIX.length());
        Path original = storage.find(name);
        byte[] bytes = Files.readAllBytes(original);
        Path thumb = storage.thumbnail(name);
        var small = ImageIO.read(thumb.toFile());
        assertEquals(400, small.getWidth());
        assertEquals(300, small.getHeight());
        assertTrue(Files.size(thumb) < bytes.length);
        assertEquals(thumb, storage.thumbnail(name));
        assertArrayEquals(bytes, Files.readAllBytes(original));
        assertNull(storage.thumbnail("../" + name));
        storage.discard(url);
        assertFalse(Files.exists(thumb));
        assertNull(storage.thumbnail(name));
    }

    @Test
    void returnsBestUniqueProductsAndSkipsWrongGenderAndMissingImages() throws Exception {
        ProductImageStorage storage = new ProductImageStorage(directory.toString());
        String red = storage.store(new MockMultipartFile(
                "image",
                "red.png",
                "image/png",
                image(Color.RED, "png")));
        String blue = storage.store(new MockMultipartFile(
                "image",
                "blue.png",
                "image/png",
                image(Color.BLUE, "png")));

        Product first = product(1, "women", red);
        Product second = product(2, "unisex", blue);
        Product men = product(3, "men", red);
        Product missing = product(
                4,
                "women",
                "/api/v1/product-images/11111111-1111-1111-1111-111111111111.jpg");

        ProductService products = mock(ProductService.class);
        when(products.getAll()).thenReturn(List.of(second, men, missing, first));
        when(products.paidSalesCounts()).thenReturn(Map.of(1L, 4L));
        PhotoSearchService search = new PhotoSearchService(products, storage);

        var query = new MockMultipartFile(
                "image",
                "query.png",
                "image/png",
                image(new Color(245, 10, 10), "png"));
        var result = search.search(query, "women", 8);

        assertEquals(List.of(1L, 2L), result.stream().map(r -> r.id()).toList());
        assertEquals(4, result.getFirst().salesCount());
        Path feature = storage.cacheDirectory().resolve(red.substring(ProductImageStorage.URL_PREFIX.length()) + ".features");
        assertTrue(Files.isRegularFile(feature));
        var restarted = new PhotoSearchService(products, storage);
        restarted.warmIndex();
        assertEquals(1L, restarted.search(query, "women", 1).getFirst().id());
        Files.write(feature, new byte[]{0});
        assertEquals(1L, new PhotoSearchService(products, storage).search(query, "women", 1).getFirst().id());
        assertTrue(Files.size(feature) > 1);
        assertTrue(Files.exists(storage.find(
                red.substring(ProductImageStorage.URL_PREFIX.length()))));
    }
}
