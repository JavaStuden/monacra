package com.monarca.config;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.monarca.common.R;
import com.monarca.service.AdminAuthService;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.http.HttpMethod;
import org.springframework.stereotype.Component;
import org.springframework.web.servlet.HandlerInterceptor;

import java.io.IOException;

@Component
public class AdminAuthInterceptor implements HandlerInterceptor {
    private final AdminAuthService auth;
    private final ObjectMapper objectMapper;

    public AdminAuthInterceptor(AdminAuthService auth, ObjectMapper objectMapper) {
        this.auth = auth;
        this.objectMapper = objectMapper;
    }

    @Override
    public boolean preHandle(HttpServletRequest request, HttpServletResponse response, Object handler)
            throws IOException {
        if (request.getRequestURI().startsWith("/api/admin/")
                || request.getRequestURI().startsWith("/admin")) {
            response.setHeader("Cache-Control", "no-store");
            response.setHeader("Pragma", "no-cache");
        }
        if (request.getRequestURI().startsWith("/api/admin/")) {
            if (!auth.isAdminOriginAllowed(request.getHeader("Origin"))) {
                writeError(response, HttpServletResponse.SC_FORBIDDEN, "ADMIN_ORIGIN_NOT_ALLOWED");
                return false;
            }
        }
        if (HttpMethod.OPTIONS.matches(request.getMethod())) {
            return true;
        }

        String path = request.getRequestURI();
        if (path.equals("/admin/login") || path.equals("/admin/login.html")
                || isAuthenticationEndpoint(request, path)) {
            return true;
        }

        if (path.startsWith("/admin") && !auth.isSessionAuthenticated(request)) {
            // Keep the browser on HTTPS even when the reverse proxy talks HTTP to Tomcat.
            response.setStatus(HttpServletResponse.SC_FOUND);
            response.setHeader("Location", request.getContextPath() + "/admin/login");
            return false;
        }
        if (!path.startsWith("/api/admin/")) {
            return true;
        }

        if (!auth.isAdminAuthenticated(request)) {
            writeError(response, HttpServletResponse.SC_UNAUTHORIZED, "ADMIN_AUTH_REQUIRED");
            return false;
        }

        boolean mutating = HttpMethod.POST.matches(request.getMethod())
                || HttpMethod.PUT.matches(request.getMethod())
                || HttpMethod.PATCH.matches(request.getMethod())
                || HttpMethod.DELETE.matches(request.getMethod());
        if (mutating && auth.isSessionAuthenticated(request) && !auth.isCsrfValid(request)) {
            writeError(response, HttpServletResponse.SC_FORBIDDEN, "ADMIN_CSRF_REQUIRED");
            return false;
        }
        return true;
    }

    private boolean isAuthenticationEndpoint(HttpServletRequest request, String path) {
        if ("GET".equalsIgnoreCase(request.getMethod())) {
            return path.equals("/api/admin/auth/session");
        }
        if ("POST".equalsIgnoreCase(request.getMethod())) {
            return path.equals("/api/admin/auth/login") || path.equals("/api/admin/auth/logout");
        }
        return false;
    }

    private void writeError(HttpServletResponse response, int status, String message) throws IOException {
        response.setStatus(status);
        response.setContentType("application/json");
        response.setCharacterEncoding("UTF-8");
        objectMapper.writeValue(response.getWriter(), R.fail(status, message));
    }
}
