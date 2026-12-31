package com.monarca.service;

import com.monarca.entity.PushCampaign;
import com.monarca.repository.PushCampaignRepository;
import com.monarca.repository.PushDeviceRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Primary;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.*;

@SpringBootTest
class PushServiceTest {
    static final List<List<String>> SENT = new ArrayList<>();

    @TestConfiguration
    static class FakeSender {
        @Bean @Primary
        PushSender fakePushSender() {
            return new PushSender() {
                public boolean configured() { return true; }
                public int send(List<String> ids, String t, String b, Map<String, String> payload) {
                    SENT.add(List.copyOf(ids));
                    return ids.size();
                }
            };
        }
    }

    @Autowired PushService push;
    @Autowired PushDeviceRepository devices;
    @Autowired PushCampaignRepository campaigns;

    @BeforeEach void clean() {
        devices.deleteAll();
        campaigns.deleteAll();
        SENT.clear();
    }

    @Test void registeringTwiceKeepsOneDevice() {
        push.register("client-abc-123", "ios", "ar", 47011);
        push.register("client-abc-123", "ios", "en", 47012);
        assertEquals(1, devices.count());
        assertEquals("en", devices.findByClientId("client-abc-123").orElseThrow().getLanguage());
        assertThrows(IllegalArgumentException.class, () -> push.register("x", "ios", "ar", 1));
        assertThrows(IllegalArgumentException.class, () -> push.register("client-abc-456", "web", "ar", 1));
    }

    @Test void sendsInBatchesToTheChosenPlatform() {
        for (int i = 0; i < 501; i++) push.register("ios-client-" + i, "ios", "ar", 47011);
        push.register("android-client-1", "android", "ar", 47011);
        PushCampaign all = push.send("عرض", "خصم 15٪ اليوم", "department/kids", "all");
        assertEquals(502, all.getDevices());
        assertEquals(502, all.getAccepted());
        assertEquals(2, SENT.size());
        SENT.clear();
        PushCampaign android = push.send("عرض", "خصم", "product/5512", "android");
        assertEquals(1, android.getDevices());
        assertEquals(List.of("android-client-1"), SENT.get(0));
    }

    @Test void rejectsBadTextAndLinks() {
        assertThrows(IllegalArgumentException.class, () -> push.send("", "x", "", "all"));
        assertThrows(IllegalArgumentException.class, () -> push.send("t", "b", "https://evil.example", "all"));
        assertThrows(IllegalArgumentException.class, () -> push.send("t", "b", "", "web"));
        assertTrue(PushService.validLink("search/جاكيت"));
        assertTrue(PushService.validLink(""));
    }
}
