package com.monarca.controller.api;

import com.monarca.common.R;
import com.monarca.service.PushService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import org.springframework.web.bind.annotation.*;

import java.util.Map;

@RestController
@RequestMapping("/api/v1/push")
@Tag(name = "Push notifications")
public class PushApiController {
    private final PushService push;

    public PushApiController(PushService push) {
        this.push = push;
    }

    public record RegisterRequest(String clientId, String platform, String language, Integer versionCode) {}

    @PostMapping("/register")
    @Operation(summary = "Register this phone for store notifications")
    public R<Map<String, Boolean>> register(@RequestBody RegisterRequest body) {
        try {
            push.register(body.clientId(), body.platform(), body.language(), body.versionCode());
            return R.ok(Map.of("registered", true));
        } catch (IllegalArgumentException e) {
            return R.fail(400, e.getMessage());
        }
    }
}
