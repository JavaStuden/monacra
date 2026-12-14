package com.monarca.controller.admin;

import com.monarca.common.R;
import com.monarca.service.AdminAuthService;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.http.CacheControl;
import org.springframework.web.bind.annotation.*;

import java.util.LinkedHashMap;
import java.util.Map;

@RestController
@RequestMapping("/api/admin/auth")
public class AdminAuthController {
    private final AdminAuthService auth;

    public AdminAuthController(AdminAuthService auth) {
        this.auth = auth;
    }

    @GetMapping("/session")
    public ResponseEntity<R<Map<String, Object>>> session(HttpServletRequest request) {
        if (!auth.isSessionAuthenticated(request)) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED)
                    .cacheControl(CacheControl.noStore())
                    .body(R.fail(HttpStatus.UNAUTHORIZED.value(), "ADMIN_AUTH_REQUIRED"));
        }
        Map<String, Object> data = new LinkedHashMap<>();
        data.put("authenticated", true);
        data.put("csrfToken", auth.csrfToken(request));
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(R.ok(data));
    }

    @PostMapping("/login")
    public ResponseEntity<R<Map<String, Object>>> login(
            @RequestBody(required = false) Map<String, Object> body,
            HttpServletRequest request) {
        String password = body == null || body.get("password") == null
                ? null : String.valueOf(body.get("password"));
        boolean lockedBeforeRequest = auth.isLocked(request.getRemoteAddr());
        if (auth.authenticatePassword(request.getRemoteAddr(), password, request)) {
            Map<String, Object> data = new LinkedHashMap<>();
            data.put("authenticated", true);
            data.put("csrfToken", auth.csrfToken(request));
            return ResponseEntity.ok().cacheControl(CacheControl.noStore())
                    .body(R.ok("Admin login successful", data));
        }
        if (!auth.isConfigured()) {
            return ResponseEntity.status(HttpStatus.SERVICE_UNAVAILABLE)
                    .cacheControl(CacheControl.noStore())
                    .body(R.fail(HttpStatus.SERVICE_UNAVAILABLE.value(), "ADMIN_AUTH_NOT_CONFIGURED"));
        }
        if (lockedBeforeRequest) {
            return ResponseEntity.status(HttpStatus.TOO_MANY_REQUESTS)
                    .cacheControl(CacheControl.noStore())
                    .body(R.fail(HttpStatus.TOO_MANY_REQUESTS.value(), "ADMIN_LOGIN_TEMPORARILY_BLOCKED"));
        }
        return ResponseEntity.status(HttpStatus.UNAUTHORIZED)
                .cacheControl(CacheControl.noStore())
                .body(R.fail(HttpStatus.UNAUTHORIZED.value(), "INVALID_ADMIN_CREDENTIALS"));
    }

    @PostMapping("/logout")
    public ResponseEntity<R<Map<String, Object>>> logout(
            @RequestHeader(value = "X-Monarca-Admin-CSRF", required = false) String csrf,
            HttpServletRequest request) {
        if (!auth.isSessionAuthenticated(request)) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED)
                    .cacheControl(CacheControl.noStore())
                    .body(R.fail(HttpStatus.UNAUTHORIZED.value(), "ADMIN_AUTH_REQUIRED"));
        }
        String expected = auth.csrfToken(request);
        if (expected == null || csrf == null || !java.security.MessageDigest.isEqual(
                expected.getBytes(java.nio.charset.StandardCharsets.UTF_8),
                csrf.getBytes(java.nio.charset.StandardCharsets.UTF_8))) {
            return ResponseEntity.status(HttpStatus.FORBIDDEN)
                    .cacheControl(CacheControl.noStore())
                    .body(R.fail(HttpStatus.FORBIDDEN.value(), "ADMIN_CSRF_REQUIRED"));
        }
        auth.logout(request);
        return ResponseEntity.ok().cacheControl(CacheControl.noStore())
                .body(R.ok(Map.of("authenticated", false)));
    }
}
