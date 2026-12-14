package com.monarca.controller;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.monarca.entity.Product;
import com.monarca.repository.ProductRepository;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;

import java.util.LinkedHashMap;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest(properties = {
        "spring.datasource.url=jdbc:h2:mem:supplier-details;DB_CLOSE_DELAY=-1",
        "spring.jpa.hibernate.ddl-auto=create-drop",
        "spring.h2.console.enabled=false",
        "monarca.security.product-admin-token=supplier-test-legacy-token",
        "stripe.secret-key=",
        "stripe.webhook-secret="
})
@AutoConfigureMockMvc
class SupplierDetailsTest {
    @Autowired MockMvc mvc;
    @Autowired ObjectMapper json;
    @Autowired ProductRepository products;

    @Test
    void historicalLinesWithoutSnapshotFlagCanBeRead() {
        var item = new com.monarca.entity.OrderItem();
        var current = new Product();
        current.setSupplierName("Current shop");
        assertFalse(item.isSupplierSnapshotCaptured());
        assertEquals("Current shop", com.monarca.dto.AdminSupplierOrderLine.from(item, current).supplierName());
        item.setSupplierSnapshotCaptured(true);
        assertNull(com.monarca.dto.AdminSupplierOrderLine.from(item, current).supplierName());
    }

    @Test
    void subcategoryCanBeAssignedAndAppearsInCustomerCatalog() throws Exception {
        Map<String, Object> product = new LinkedHashMap<>(Map.of(
                "name", "Subcategory test",
                "enName", "Subcategory test",
                "category", "clothes",
                "price", 25,
                "stock", 2,
                "fulfillmentSource", "iraq",
                "colors", "black",
                "sizes", "M",
                "subCategory", "T-Shirts"
        ));

        MvcResult saved = mvc.perform(post("/api/admin/products")
                        .header("X-Product-Admin-Token", "supplier-test-legacy-token")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsBytes(product)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.subCategory").value("t-shirts"))
                .andReturn();
        long productId = json.readTree(saved.getResponse().getContentAsString()).path("data").path("id").asLong();

        mvc.perform(get("/api/v1/products/" + productId))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.subCategory").value("t-shirts"));

        product.put("id", productId);
        product.put("subCategory", "Not valid!");
        mvc.perform(post("/api/admin/products")
                        .header("X-Product-Admin-Token", "supplier-test-legacy-token")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsBytes(product)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.code").value(400))
                .andExpect(jsonPath("$.message").value("INVALID_PRODUCT_SUBCATEGORY"));
    }

    @Test
    void suppliersAreAdminOnlyAndOrderLinesKeepTheirPurchaseSnapshot() throws Exception {
        Map<String, Object> product = new LinkedHashMap<>();
        product.put("name", "Supplier isolation test");
        product.put("enName", "Supplier isolation test");
        product.put("category", "clothes");
        product.put("price", 120);
        product.put("stock", 3);
        product.put("fulfillmentSource", "iraq");
        product.put("colors", "black");
        product.put("sizes", "M");
        product.put("supplierPlatform", "taobao");
        product.put("supplierUrl", "https://item.taobao.com/item.htm?id=123456");
        product.put("supplierName", "Test supplier shop");
        product.put("supplierPriceCny", 48.50);
        product.put("supplierNotes", "Black code 01, M code 02");

        MvcResult saved = mvc.perform(post("/api/admin/products")
                        .header("X-Product-Admin-Token", "supplier-test-legacy-token")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsBytes(product)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.supplierPlatform").value("taobao"))
                .andExpect(jsonPath("$.data.supplierUrl").value("https://item.taobao.com/item.htm?id=123456"))
                .andExpect(jsonPath("$.data.supplierName").value("Test supplier shop"))
                .andExpect(jsonPath("$.data.supplierPriceCny").value(48.5))
                .andExpect(jsonPath("$.data.supplierNotes").value("Black code 01, M code 02"))
                .andReturn();
        long productId = json.readTree(saved.getResponse().getContentAsString()).path("data").path("id").asLong();

        JsonNode adminProducts = json.readTree(mvc.perform(get("/api/admin/products")
                        .header("X-Product-Admin-Token", "supplier-test-legacy-token"))
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString()).path("data");
        JsonNode savedProduct = null;
        for (JsonNode item : adminProducts) {
            if (item.path("id").asLong() == productId) savedProduct = item;
        }
        assertNotNull(savedProduct);
        assertEquals("https://item.taobao.com/item.htm?id=123456", savedProduct.path("supplierUrl").asText());

        JsonNode publicList = json.readTree(mvc.perform(get("/api/v1/products"))
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsString());
        JsonNode publicProduct = publicList.path("data").findValuesAsText("id").contains(String.valueOf(productId))
                ? json.readTree(mvc.perform(get("/api/v1/products/" + productId))
                    .andExpect(status().isOk()).andReturn().getResponse().getContentAsString()).path("data")
                : null;
        assertNotNull(publicProduct);
        assertSupplierFieldsAbsent(publicProduct);
        assertSupplierFieldsAbsent(publicList.path("data").get(0));

        Map<String, Object> orderRequest = new LinkedHashMap<>();
        orderRequest.put("items", java.util.List.of(Map.of(
                "productId", productId, "color", "black", "size", "M", "qty", 1)));
        orderRequest.put("customerName", "Test customer");
        orderRequest.put("customerPhone", "+9647700000000");
        orderRequest.put("city", "Baghdad");
        orderRequest.put("area", "Test area");
        orderRequest.put("street", "Test street");
        orderRequest.put("paymentMethod", "stripe");
        orderRequest.put("expectedTotal", 120);
        MvcResult placed = mvc.perform(post("/api/v1/orders")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsBytes(orderRequest)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.items[0].supplierUrl").doesNotExist())
                .andExpect(jsonPath("$.data.items[0].supplierName").doesNotExist())
                .andExpect(jsonPath("$.data.items[0].supplierPriceCny").doesNotExist())
                .andReturn();
        String orderId = json.readTree(placed.getResponse().getContentAsString()).path("data").path("id").asText();

        Product editedProduct = products.findById(productId).orElseThrow();
        editedProduct.setSupplierUrl("https://item.taobao.com/item.htm?id=changed");
        editedProduct.setSupplierPriceCny(new java.math.BigDecimal("99.00"));
        products.saveAndFlush(editedProduct);

        mvc.perform(get("/api/admin/orders/" + orderId + "/supplier-items"))
                .andExpect(status().isUnauthorized());

        JsonNode customerOrder = json.readTree(mvc.perform(get("/api/v1/orders/" + orderId))
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsString()).path("data");
        assertFalse(customerOrder.toString().contains("supplier"));

        mvc.perform(get("/api/admin/orders/" + orderId + "/supplier-items")
                        .header("X-Product-Admin-Token", "supplier-test-legacy-token"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data[0].productId").value(productId))
                .andExpect(jsonPath("$.data[0].productName").value("Supplier isolation test"))
                .andExpect(jsonPath("$.data[0].color").value("black"))
                .andExpect(jsonPath("$.data[0].size").value("M"))
                .andExpect(jsonPath("$.data[0].qty").value(1))
                .andExpect(jsonPath("$.data[0].supplierPlatform").value("taobao"))
                .andExpect(jsonPath("$.data[0].supplierUrl").value("https://item.taobao.com/item.htm?id=123456"))
                .andExpect(jsonPath("$.data[0].supplierName").value("Test supplier shop"))
                .andExpect(jsonPath("$.data[0].supplierPriceCny").value(48.5))
                .andExpect(jsonPath("$.data[0].supplierNotes").value("Black code 01, M code 02"));
    }

    @Test
    void supplierLinksRequireSafeHttpUrlsAndKnownPlatforms() throws Exception {
        for (Map<String, Object> invalid : java.util.List.of(
                Map.<String, Object>of("supplierPlatform", "unknown"),
                Map.<String, Object>of("supplierPlatform", "other", "supplierUrl", "javascript:alert(1)"),
                Map.<String, Object>of("supplierPlatform", "other", "supplierUrl", "https://user:password@example.com/item")
        )) {
            Map<String, Object> product = new LinkedHashMap<>(Map.of(
                    "name", "Invalid supplier test",
                    "category", "clothes",
                    "price", 20,
                    "stock", 1,
                    "fulfillmentSource", "iraq"
            ));
            product.putAll(invalid);
            mvc.perform(post("/api/admin/products")
                            .header("X-Product-Admin-Token", "supplier-test-legacy-token")
                            .contentType(MediaType.APPLICATION_JSON)
                            .content(json.writeValueAsBytes(product)))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.code").value(400))
                    .andExpect(jsonPath("$.message").value("INVALID_SUPPLIER_DETAILS"));
        }
    }

    private void assertSupplierFieldsAbsent(JsonNode product) {
        for (String field : new String[]{
                "supplierPlatform", "supplierUrl", "supplierName", "supplierPriceCny", "supplierNotes"
        }) {
            assertFalse(product.has(field), field + " must not appear in public product data");
        }
    }
}
