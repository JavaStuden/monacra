package com.monarca.controller;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.mock.web.MockHttpSession;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;

import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest(properties = {
        "spring.datasource.url=jdbc:h2:mem:admin-auth;DB_CLOSE_DELAY=-1",
        "spring.jpa.hibernate.ddl-auto=create-drop",
        "spring.h2.console.enabled=false",
        "monarca.security.admin-password=admin-auth-test-password",
        "monarca.security.product-admin-token=admin-auth-legacy-test-token",
        "stripe.secret-key=",
        "stripe.webhook-secret="
})
@AutoConfigureMockMvc
class AdminAuthenticationTest {
    @Autowired MockMvc mvc;
    @Autowired ObjectMapper json;

    @Test
    void anonymousAdminPagesAndApiAreBlockedWhileCustomerCatalogRemainsPublic() throws Exception {
        mvc.perform(get("/admin"))
                .andExpect(status().isFound())
                .andExpect(redirectedUrl("/admin/login"));
        mvc.perform(get("/admin/index.html"))
                .andExpect(status().isFound())
                .andExpect(redirectedUrl("/admin/login"));

        for (String path : new String[]{
                "/api/admin/dashboard",
                "/api/admin/orders",
                "/api/admin/products",
                "/api/admin/coupons",
                "/api/admin/returns",
                "/api/admin/config"
        }) {
            mvc.perform(get(path))
                    .andExpect(status().isUnauthorized())
                    .andExpect(jsonPath("$.message").value("ADMIN_AUTH_REQUIRED"));
        }

        mvc.perform(get("/api/v1/products")).andExpect(status().isOk());
    }

    @Test
    void adminApiRejectsUntrustedBrowserOrigins() throws Exception {
        mvc.perform(get("/api/admin/dashboard")
                        .header("Origin", "https://attacker.example")
                        .header("X-Product-Admin-Token", "admin-auth-legacy-test-token"))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.message").value("ADMIN_ORIGIN_NOT_ALLOWED"));
    }

    @Test
    void loginSessionRequiresCsrfForWritesAndLogoutEndsTheSession() throws Exception {
        mvc.perform(post("/api/admin/auth/login")
                        .contentType("application/json")
                        .content("{\"password\":\"wrong-password\"}"))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.message").value("INVALID_ADMIN_CREDENTIALS"));

        MvcResult login = mvc.perform(post("/api/admin/auth/login")
                        .contentType("application/json")
                        .content("{\"password\":\"admin-auth-test-password\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.authenticated").value(true))
                .andReturn();

        MockHttpSession session = (MockHttpSession) login.getRequest().getSession(false);
        assertNotNull(session);
        JsonNode response = json.readTree(login.getResponse().getContentAsString());
        String csrfToken = response.path("data").path("csrfToken").asText();
        assertNotNull(csrfToken);

        mvc.perform(get("/admin").session(session))
                .andExpect(status().isOk())
                .andExpect(header().string("Cache-Control", "no-store"));

        mvc.perform(get("/api/admin/dashboard").session(session))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.code").value(200));

        mvc.perform(post("/api/admin/config")
                        .session(session)
                        .param("key", "security.test")
                        .param("value", "blocked"))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.message").value("ADMIN_CSRF_REQUIRED"));

        mvc.perform(post("/api/admin/config")
                        .session(session)
                        .header("X-Monarca-Admin-CSRF", csrfToken)
                        .param("key", "security.test")
                        .param("value", "allowed"))
                .andExpect(status().isOk());

        mvc.perform(post("/api/admin/auth/logout")
                        .session(session)
                        .header("X-Monarca-Admin-CSRF", csrfToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.authenticated").value(false));

        mvc.perform(get("/api/admin/dashboard")).andExpect(status().isUnauthorized());
    }

    @Test
    void repeatedInvalidPasswordsAreTemporarilyRateLimitedPerRemoteAddress() throws Exception {
        for (int attempt = 0; attempt < 5; attempt++) {
            mvc.perform(post("/api/admin/auth/login")
                            .with(request -> {
                                request.setRemoteAddr("198.51.100.41");
                                return request;
                            })
                            .contentType("application/json")
                            .content("{\"password\":\"wrong-password\"}"))
                    .andExpect(status().isUnauthorized());
        }

        mvc.perform(post("/api/admin/auth/login")
                        .with(request -> {
                            request.setRemoteAddr("198.51.100.41");
                            return request;
                        })
                        .contentType("application/json")
                        .content("{\"password\":\"admin-auth-test-password\"}"))
                .andExpect(status().isTooManyRequests())
                .andExpect(jsonPath("$.message").value("ADMIN_LOGIN_TEMPORARILY_BLOCKED"));
    }
}
