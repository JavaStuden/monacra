package com.monarca.service;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * Calls the URL-enabled uniCloud function "monarca-push" (see monarca-uniapp/uniCloud-aliyun),
 * which sends through uni-push 2.0. Both values come from the environment:
 * MONARCA_PUSH_URL and MONARCA_PUSH_SECRET.
 */
@Component
public class UniPushSender implements PushSender {
    private final ObjectMapper json;
    private final String url;
    private final String secret;
    private final HttpClient http = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(10)).build();

    public UniPushSender(ObjectMapper json,
                         @Value("${monarca.push.function-url:}") String url,
                         @Value("${monarca.push.secret:}") String secret) {
        this.json = json;
        this.url = url == null ? "" : url.trim();
        this.secret = secret == null ? "" : secret.trim();
    }

    @Override
    public boolean configured() {
        return url.startsWith("https://") && secret.length() >= 16;
    }

    @Override
    public int send(List<String> clientIds, String title, String body, Map<String, String> payload) throws Exception {
        Map<String, Object> request = new LinkedHashMap<>();
        request.put("clientIds", clientIds);
        request.put("title", title);
        request.put("content", body);
        request.put("payload", payload);
        HttpRequest call = HttpRequest.newBuilder(URI.create(url))
                .timeout(Duration.ofSeconds(30))
                .header("Content-Type", "application/json")
                .header("X-Monarca-Push-Secret", secret)
                .POST(HttpRequest.BodyPublishers.ofByteArray(json.writeValueAsBytes(request)))
                .build();
        HttpResponse<String> response = http.send(call, HttpResponse.BodyHandlers.ofString());
        if (response.statusCode() / 100 != 2) {
            throw new IllegalStateException("PUSH_HTTP_" + response.statusCode());
        }
        JsonNode result = json.readTree(response.body());
        if (result.path("errCode").asInt(0) != 0) {
            throw new IllegalStateException("PUSH_" + result.path("errMsg").asText("FAILED"));
        }
        return result.path("accepted").asInt(clientIds.size());
    }
}
