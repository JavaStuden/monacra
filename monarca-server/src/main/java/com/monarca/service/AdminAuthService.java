package com.monarca.service;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpSession;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.time.Duration;
import java.time.Instant;
import java.util.Base64;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

@Service
public class AdminAuthService {
    public static final String SESSION_AUTHENTICATED = "MONARCA_ADMIN_AUTHENTICATED";
    public static final String SESSION_CSRF = "MONARCA_ADMIN_CSRF";
    public static final String LEGACY_TOKEN_HEADER = "X-Product-Admin-Token";

    private static final int MAX_FAILURES = 5;
    private static final Duration FAILURE_WINDOW = Duration.ofMinutes(15);
    private static final Duration LOCKOUT = Duration.ofMinutes(15);

    private final String adminPassword;
    private final String adminOrigin;
    private final String legacyAdminToken;
    private final SecureRandom secureRandom = new SecureRandom();
    private final Map<String, AttemptWindow> attempts = new ConcurrentHashMap<>();

    public AdminAuthService(
            @Value("${monarca.security.admin-password:}") String adminPassword,
            @Value("${monarca.security.admin-origin:https://itsmonarca.com}") String adminOrigin,
            @Value("${monarca.security.product-admin-token:}") String legacyAdminToken) {
        this.adminPassword = adminPassword == null ? "" : adminPassword;
        this.adminOrigin = adminOrigin == null ? "" : adminOrigin;
        this.legacyAdminToken = legacyAdminToken == null ? "" : legacyAdminToken;
    }

    public boolean isConfigured() {
        return !adminPassword.isBlank();
    }

    public boolean authenticatePassword(String remoteAddress, String submittedPassword, HttpServletRequest request) {
        if (!isConfigured() || submittedPassword == null || submittedPassword.isBlank()
                || isLocked(remoteAddress)) {
            return false;
        }

        boolean valid = MessageDigest.isEqual(
                adminPassword.getBytes(StandardCharsets.UTF_8),
                submittedPassword.getBytes(StandardCharsets.UTF_8));
        if (!valid) {
            recordFailure(remoteAddress);
            return false;
        }

        attempts.remove(normalizeAddress(remoteAddress));
        HttpSession existingSession = request.getSession(false);
        HttpSession session = request.getSession(true);
        if (existingSession != null) {
            request.changeSessionId();
        }
        session.setAttribute(SESSION_AUTHENTICATED, Boolean.TRUE);
        session.setAttribute(SESSION_CSRF, newCsrfToken());
        session.setMaxInactiveInterval((int) Duration.ofHours(8).toSeconds());
        return true;
    }

    public void logout(HttpServletRequest request) {
        HttpSession session = request.getSession(false);
        if (session != null) {
            session.invalidate();
        }
    }

    public boolean isSessionAuthenticated(HttpServletRequest request) {
        HttpSession session = request.getSession(false);
        return session != null && Boolean.TRUE.equals(session.getAttribute(SESSION_AUTHENTICATED));
    }

    public boolean isLegacyTokenValid(String token) {
        return !legacyAdminToken.isBlank() && token != null
                && MessageDigest.isEqual(
                legacyAdminToken.getBytes(StandardCharsets.UTF_8),
                token.getBytes(StandardCharsets.UTF_8));
    }

    public boolean isAdminOriginAllowed(String origin) {
        if (origin == null || origin.isBlank()) return true;
        if (adminOrigin.isBlank()) return false;
        return java.util.Arrays.stream(adminOrigin.split(","))
                .map(String::trim)
                .anyMatch(allowed -> MessageDigest.isEqual(
                        allowed.getBytes(StandardCharsets.UTF_8),
                        origin.getBytes(StandardCharsets.UTF_8)));
    }

    public boolean isAdminAuthenticated(HttpServletRequest request) {
        return isSessionAuthenticated(request)
                || (!isConfigured() && isLegacyTokenValid(request.getHeader(LEGACY_TOKEN_HEADER)));
    }

    public boolean isCsrfValid(HttpServletRequest request) {
        if (!isSessionAuthenticated(request)) {
            return true;
        }
        HttpSession session = request.getSession(false);
        String expected = session == null ? null : (String) session.getAttribute(SESSION_CSRF);
        String submitted = request.getHeader("X-Monarca-Admin-CSRF");
        return expected != null && submitted != null
                && MessageDigest.isEqual(
                expected.getBytes(StandardCharsets.UTF_8),
                submitted.getBytes(StandardCharsets.UTF_8));
    }

    public String csrfToken(HttpServletRequest request) {
        HttpSession session = request.getSession(false);
        if (!isSessionAuthenticated(request) || session == null) {
            return null;
        }
        return (String) session.getAttribute(SESSION_CSRF);
    }

    public boolean isLocked(String remoteAddress) {
        String key = normalizeAddress(remoteAddress);
        AttemptWindow window = attempts.get(key);
        if (window == null) return false;
        Instant now = Instant.now();
        if (window.lockedUntil != null && window.lockedUntil.isAfter(now)) return true;
        Instant expiry = window.lockedUntil == null
                ? window.windowStarted.plus(FAILURE_WINDOW)
                : window.lockedUntil;
        if (now.isAfter(expiry)) attempts.remove(key, window);
        return false;
    }

    private void recordFailure(String remoteAddress) {
        String key = normalizeAddress(remoteAddress);
        Instant now = Instant.now();
        attempts.compute(key, (ignored, existing) -> {
            AttemptWindow window = existing;
            if (window == null
                    || now.isAfter(window.windowStarted.plus(FAILURE_WINDOW))
                    || window.lockedUntil != null && !window.lockedUntil.isAfter(now)) {
                window = new AttemptWindow(now, 0, null);
            }
            int failures = window.failures + 1;
            Instant lockedUntil = failures >= MAX_FAILURES ? now.plus(LOCKOUT) : null;
            return new AttemptWindow(window.windowStarted, failures, lockedUntil);
        });
    }

    private String newCsrfToken() {
        byte[] token = new byte[32];
        secureRandom.nextBytes(token);
        return Base64.getUrlEncoder().withoutPadding().encodeToString(token);
    }

    private String normalizeAddress(String remoteAddress) {
        return remoteAddress == null || remoteAddress.isBlank() ? "unknown" : remoteAddress;
    }

    private record AttemptWindow(Instant windowStarted, int failures, Instant lockedUntil) {
    }
}
