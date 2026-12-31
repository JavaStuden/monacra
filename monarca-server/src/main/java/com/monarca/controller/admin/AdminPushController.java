package com.monarca.controller.admin;

import com.monarca.common.R;
import com.monarca.entity.PushCampaign;
import com.monarca.service.PushService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import org.springframework.web.bind.annotation.*;

import java.util.Map;

@RestController
@RequestMapping("/api/admin/push")
@Tag(name = "Admin push notifications")
public class AdminPushController {
    private final PushService push;

    public AdminPushController(PushService push) {
        this.push = push;
    }

    public record SendRequest(String title, String body, String link, String audience) {}

    @GetMapping
    @Operation(summary = "Registered phones and recent notifications")
    public R<Map<String, Object>> stats() {
        return R.ok(push.stats());
    }

    @PostMapping("/send")
    @Operation(summary = "Send a notification to the app's customers")
    public R<PushCampaign> send(@RequestBody SendRequest body) {
        try {
            return R.ok(push.send(body.title(), body.body(), body.link(), body.audience()));
        } catch (IllegalArgumentException e) {
            return R.fail(400, e.getMessage());
        } catch (IllegalStateException e) {
            return R.fail(503, e.getMessage());
        }
    }
}
