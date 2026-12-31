package com.monarca.controller;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.monarca.repository.ProductRepository;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.web.servlet.MockMvc;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.Set;
import static org.junit.jupiter.api.Assertions.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest(properties = {"spring.datasource.url=jdbc:h2:mem:departments;DB_CLOSE_DELAY=-1",
        "spring.jpa.hibernate.ddl-auto=create-drop", "spring.h2.console.enabled=false",
        "monarca.security.product-admin-token=local-test-only", "stripe.secret-key=", "stripe.webhook-secret="})
@AutoConfigureMockMvc
class ProductDepartmentsTest {
    @Autowired MockMvc mvc;
    @Autowired ObjectMapper json;
    @Autowired ProductRepository products;

    private Map<String, Object> fields(String marker, String gender, String category, String source) {
        var fields = new LinkedHashMap<String, Object>(Map.of("name", marker, "category", category,
                "price", 120, "stock", 5, "fulfillmentSource", source));
        if (gender != null) fields.put("gender", gender);
        return fields;
    }
    private JsonNode save(Map<String, Object> fields) throws Exception {
        var result = mvc.perform(post("/api/admin/products").contentType("application/json")
                .content(json.writeValueAsBytes(fields)).header("X-Product-Admin-Token", "local-test-only"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.code").value(200)).andReturn();
        return json.readTree(result.getResponse().getContentAsString()).path("data");
    }
    private Set<Long> ids(String query, String gender, String category, String source) throws Exception {
        var request = get("/api/v1/products").param("query", query);
        if (gender != null) request.param("gender", gender);
        if (category != null) request.param("category", category);
        if (source != null) request.param("source", source);
        var result = mvc.perform(request).andExpect(jsonPath("$.code").value(200)).andReturn();
        Set<Long> ids = new HashSet<>();
        json.readTree(result.getResponse().getContentAsString()).path("data").forEach(p -> ids.add(p.path("id").asLong()));
        return ids;
    }
    @Test void filtersDepartmentsAndCombinesCategorySearchAndSource() throws Exception {
        String key = "dept-filter";
        long women = save(fields(key, "women", "clothes", "iraq")).path("id").asLong();
        long men = save(fields(key, "men", "clothes", "china")).path("id").asLong();
        long shared = save(fields(key, "unisex", "bags", "iraq")).path("id").asLong();
        assertEquals(Set.of(women, shared), ids(key, "women", null, null));
        assertEquals(Set.of(men, shared), ids(key, "men", null, null));
        assertEquals(Set.of(shared), ids(key, "unisex", null, null));
        assertEquals(Set.of(women, men, shared), ids(key, null, null, null));
        assertEquals(Set.of(men), ids(key, "men", "clothes", "china"));
        assertEquals(Set.of(), ids(key, "men", "clothes", "iraq"));
        mvc.perform(get("/api/v1/products/" + women)).andExpect(jsonPath("$.data.id").value(women));
    }
    @Test void kidsDepartmentHoldsGirlsBoysAndBabyOnly() throws Exception {
        String key = "dept-kids";
        long women = save(fields(key, "women", "clothes", "china")).path("id").asLong();
        long shared = save(fields(key, "unisex", "bags", "china")).path("id").asLong();
        long girls = save(fields(key, "girls", "clothes", "china")).path("id").asLong();
        long boys = save(fields(key, "boys", "clothes", "china")).path("id").asLong();
        long baby = save(fields(key, "baby", "clothes", "china")).path("id").asLong();
        assertEquals(Set.of(girls, boys, baby), ids(key, "kids", null, null));
        assertEquals(Set.of(girls), ids(key, "girls", null, null));
        assertEquals(Set.of(women, shared), ids(key, "women", null, null));
        var response = mvc.perform(get("/api/v1/catalog/index").param("gender", "kids"))
                .andExpect(jsonPath("$.code").value(200)).andReturn();
        Set<Long> visible = new HashSet<>();
        json.readTree(response.getResponse().getContentAsString()).path("data").forEach(i -> visible.add(i.path("id").asLong()));
        assertTrue(visible.containsAll(Set.of(girls, boys, baby)));
        assertFalse(visible.contains(women));
        assertFalse(visible.contains(shared));
        var bad = fields(key, "kid", "clothes", "china");
        mvc.perform(post("/api/admin/products").contentType("application/json")
                .content(json.writeValueAsBytes(bad)).header("X-Product-Admin-Token", "local-test-only"))
                .andExpect(jsonPath("$.code").value(400));
    }
    @Test void feedIndexAndBatchesRespectDepartmentsDeletionsAndPublicFields() throws Exception {
        long legacy = save(fields("feed legacy", "women", "bags", "iraq")).path("id").asLong();
        var old = products.findById(legacy).orElseThrow();
        old.setGender(null);
        products.saveAndFlush(old);
        long men = save(fields("feed men", "men", "shoes", "china")).path("id").asLong();
        long shared = save(fields("feed shared", "unisex", "bags", "iraq")).path("id").asLong();
        long removed = save(fields("feed removed", "unisex", "bags", "iraq")).path("id").asLong();
        products.markDeleted(removed, java.time.LocalDateTime.now());
        for (String gender : Set.of("women", "men")) {
            var response = mvc.perform(get("/api/v1/catalog/index").param("gender", gender))
                    .andExpect(jsonPath("$.code").value(200)).andReturn();
            Set<Long> visible = new HashSet<>();
            for (JsonNode item : json.readTree(response.getResponse().getContentAsString()).path("data")) {
                visible.add(item.path("id").asLong());
                assertFalse(item.has("imageUrls"));
                assertFalse(item.has("supplierUrl"));
                assertTrue(item.has("salesCount"));
                assertTrue(item.has("category"));
                assertTrue(item.has("subCategory"));
            }
            assertTrue(visible.contains(shared));
            assertFalse(visible.contains(removed));
            assertEquals(gender.equals("women"), visible.contains(legacy));
            assertEquals(gender.equals("men"), visible.contains(men));
        }
        mvc.perform(get("/api/v1/catalog/items").param("ids", men + "," + removed + "," + men))
                .andExpect(jsonPath("$.data.length()").value(1)).andExpect(jsonPath("$.data[0].id").value(men))
                .andExpect(jsonPath("$.data[0].supplierUrl").doesNotExist());
        mvc.perform(get("/api/v1/catalog/items").param("ids", String.valueOf(shared)).param("brief", "true"))
                .andExpect(jsonPath("$.data[0].stock").value(5))
                .andExpect(jsonPath("$.data[0].imageUrls").doesNotExist())
                .andExpect(jsonPath("$.data[0].supplierUrl").doesNotExist());
        mvc.perform(get("/api/v1/catalog/items").param("ids", "1,".repeat(200) + "1"))
                .andExpect(jsonPath("$.code").value(400));
        mvc.perform(get("/api/v1/catalog/index").param("gender", "other"))
                .andExpect(jsonPath("$.code").value(400));
    }
    @Test void defaultProductResultsPutRecentlyAddedOrUpdatedProductsFirst() throws Exception {
        String key = "dept-order";
        long older = save(fields(key + " older", "women", "clothes", "iraq")).path("id").asLong();
        long newer = save(fields(key + " newer", "women", "clothes", "iraq")).path("id").asLong();

        var update = fields(key + " older", "women", "clothes", "iraq");
        update.put("id", older);
        Thread.sleep(10);
        save(update);

        var response = mvc.perform(get("/api/v1/products").param("query", key))
                .andExpect(status().isOk()).andExpect(jsonPath("$.code").value(200)).andReturn();
        JsonNode items = json.readTree(response.getResponse().getContentAsString()).path("data");

        assertEquals(2, items.size());
        assertEquals(older, items.get(0).path("id").asLong());
        assertEquals(newer, items.get(1).path("id").asLong());
    }
    @Test void legacyRecordsStayInWomenAndOldEditorsPreserveExistingMen() throws Exception {
        var fields = fields("dept-compat", "men", "clothes", "iraq");
        long id = save(fields).path("id").asLong();
        fields.remove("gender"); fields.put("id", id);
        save(fields);
        assertEquals("men", products.findById(id).orElseThrow().getGender());
        long legacy = save(fields("dept-compat", null, "clothes", "iraq")).path("id").asLong();
        var product = products.findById(legacy).orElseThrow();
        product.setGender(null); products.saveAndFlush(product);
        assertEquals(Set.of(legacy), ids("dept-compat", "women", null, null));
        assertEquals(Set.of(id), ids("dept-compat", "men", null, null));
    }
    @Test void rejectsInvalidAudienceWithoutChangingExistingProduct() throws Exception {
        var fields = fields("dept-invalid", "men", "clothes", "iraq");
        long id = save(fields).path("id").asLong();
        fields.put("id", id); fields.put("gender", "other");
        mvc.perform(post("/api/admin/products").contentType("application/json").content(json.writeValueAsBytes(fields))
                .header("X-Product-Admin-Token", "local-test-only"))
                .andExpect(jsonPath("$.code").value(400)).andExpect(jsonPath("$.message").value("INVALID_PRODUCT_GENDER"));
        assertEquals("men", products.findById(id).orElseThrow().getGender());
        mvc.perform(get("/api/v1/products").param("gender", "other"))
                .andExpect(jsonPath("$.code").value(400));
    }
    @Test void unisexIsOneProductWithSharedStockAndReclassificationKeepsItsId() throws Exception {
        var fields = fields("dept-shared", "unisex", "shoes", "iraq");
        long id = save(fields).path("id").asLong();
        assertEquals(Set.of(id), ids("dept-shared", "women", null, null));
        assertEquals(Set.of(id), ids("dept-shared", "men", null, null));
        fields.put("id", id); fields.put("stock", 2); fields.put("gender", "men");
        save(fields);
        assertEquals(2, products.findById(id).orElseThrow().getStock());
        assertEquals(Set.of(), ids("dept-shared", "women", null, null));
        assertEquals(Set.of(id), ids("dept-shared", "men", null, null));
    }
}
