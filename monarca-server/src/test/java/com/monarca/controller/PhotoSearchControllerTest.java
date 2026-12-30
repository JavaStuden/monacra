package com.monarca.controller;

import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.servlet.MockMvc;

import javax.imageio.ImageIO;
import java.awt.Color;
import java.awt.image.BufferedImage;
import java.io.ByteArrayOutputStream;
import java.nio.file.Path;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest(properties = {
        "spring.datasource.url=jdbc:h2:mem:photo-search;DB_CLOSE_DELAY=-1",
        "spring.jpa.hibernate.ddl-auto=create-drop",
        "spring.h2.console.enabled=false",
        "monarca.security.product-admin-token=local-test-only",
        "stripe.secret-key=",
        "stripe.webhook-secret="
})
@AutoConfigureMockMvc
class PhotoSearchControllerTest {
    @TempDir static Path directory;

    @DynamicPropertySource
    static void storage(DynamicPropertyRegistry registry) {
        registry.add(
                "monarca.product-images.directory",
                () -> directory.toString());
    }

    @Autowired MockMvc mvc;
    @Autowired ObjectMapper json;

    private byte[] image(Color color) throws Exception {
        BufferedImage image = new BufferedImage(48, 36, BufferedImage.TYPE_INT_RGB);
        var graphics = image.createGraphics();
        graphics.setColor(color);
        graphics.fillRect(0, 0, image.getWidth(), image.getHeight());
        graphics.dispose();
        var out = new ByteArrayOutputStream();
        ImageIO.write(image, "png", out);
        return out.toByteArray();
    }

    private long save(String name, String gender, Color color) throws Exception {
        Map<String, Object> fields = new LinkedHashMap<>(Map.of(
                "name", name,
                "gender", gender,
                "category", "clothes",
                "price", 20,
                "stock", 3,
                "fulfillmentSource", "iraq"));
        var product = new MockMultipartFile(
                "product",
                "",
                "application/json",
                json.writeValueAsBytes(fields));
        var order = new MockMultipartFile(
                "imageOrder",
                "",
                "application/json",
                json.writeValueAsBytes(List.of("new")));
        var photo = new MockMultipartFile(
                "images",
                "photo.png",
                "image/png",
                image(color));
        var result = mvc.perform(
                        multipart("/api/admin/products")
                                .file(product)
                                .file(order)
                                .file(photo)
                                .header(
                                        "X-Product-Admin-Token",
                                        "local-test-only"))
                .andExpect(jsonPath("$.code").value(200))
                .andReturn();
        return json.readTree(
                        result.getResponse().getContentAsString())
                .at("/data/id")
                .asLong();
    }

    @Test
    void endpointReturnsRealDepartmentMatchesAndRejectsInvalidRequests() throws Exception {
        long red = save("red match", "women", Color.RED);
        save("blue shared", "unisex", Color.BLUE);
        long men = save("red men", "men", Color.RED);

        var query = new MockMultipartFile(
                "image",
                "query.png",
                "image/png",
                image(new Color(250, 5, 5)));

        mvc.perform(
                        multipart("/api/v1/photo-search")
                                .file(query)
                                .param("gender", "women")
                                .param("limit", "2"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.code").value(200))
                .andExpect(jsonPath("$.data[0].id").value(red))
                .andExpect(jsonPath("$.data[?(@.id == " + men + ")]").isEmpty());

        mvc.perform(
                        multipart("/api/v1/photo-search")
                                .file(query)
                                .param("gender", "other"))
                .andExpect(jsonPath("$.code").value(400))
                .andExpect(jsonPath("$.message").value("INVALID_PRODUCT_GENDER"));

        mvc.perform(
                        multipart("/api/v1/photo-search")
                                .file(query)
                                .param("gender", "women")
                                .param("limit", "0"))
                .andExpect(jsonPath("$.code").value(400))
                .andExpect(jsonPath("$.message").value("INVALID_PHOTO_SEARCH_LIMIT"));
    }
}
