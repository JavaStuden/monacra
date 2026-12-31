package com.monarca.service;

import com.monarca.entity.PushCampaign;
import com.monarca.entity.PushDevice;
import com.monarca.repository.PushCampaignRepository;
import com.monarca.repository.PushDeviceRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.*;
import java.util.regex.Pattern;

@Service
public class PushService {
    static final int BATCH = 500;
    private static final Pattern CLIENT_ID = Pattern.compile("[A-Za-z0-9_\\-:.]{8,128}");
    /** In-app destinations a notification may open. */
    private static final Pattern LINK = Pattern.compile(
            "(product/\\d{1,12}|department/(women|men|kids)|search/[^/<>\"'\\s]{1,60}|home)?");

    private final PushDeviceRepository devices;
    private final PushCampaignRepository campaigns;
    private final PushSender sender;

    public PushService(PushDeviceRepository devices, PushCampaignRepository campaigns, PushSender sender) {
        this.devices = devices;
        this.campaigns = campaigns;
        this.sender = sender;
    }

    public static boolean validLink(String link) {
        return link == null || LINK.matcher(link.trim()).matches();
    }

    @Transactional
    public void register(String clientId, String platform, String language, Integer versionCode) {
        if (clientId == null || !CLIENT_ID.matcher(clientId).matches()) {
            throw new IllegalArgumentException("INVALID_PUSH_CLIENT");
        }
        String os = "ios".equals(platform) ? "ios" : "android".equals(platform) ? "android" : null;
        if (os == null) throw new IllegalArgumentException("INVALID_PUSH_PLATFORM");
        PushDevice device = devices.findByClientId(clientId).orElseGet(() -> {
            PushDevice d = new PushDevice();
            d.setClientId(clientId);
            d.setCreatedAt(LocalDateTime.now());
            return d;
        });
        device.setPlatform(os);
        device.setLanguage("en".equals(language) ? "en" : "ar");
        device.setVersionCode(versionCode != null && versionCode > 0 && versionCode < 10_000_000 ? versionCode : null);
        device.setLastSeenAt(LocalDateTime.now());
        devices.save(device);
    }

    public Map<String, Object> stats() {
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("configured", sender.configured());
        out.put("total", devices.count());
        out.put("ios", devices.countByPlatform("ios"));
        out.put("android", devices.countByPlatform("android"));
        out.put("recent", campaigns.findTop20ByOrderBySentAtDesc());
        return out;
    }

    public PushCampaign send(String title, String body, String link, String audience) {
        String t = title == null ? "" : title.trim();
        String b = body == null ? "" : body.trim();
        String l = link == null ? "" : link.trim();
        String a = audience == null || audience.isBlank() ? "all" : audience.trim();
        if (t.isEmpty() || t.length() > 80 || b.isEmpty() || b.length() > 300) {
            throw new IllegalArgumentException("INVALID_PUSH_TEXT");
        }
        if (!validLink(l)) throw new IllegalArgumentException("INVALID_PUSH_LINK");
        if (!Set.of("all", "ios", "android").contains(a)) throw new IllegalArgumentException("INVALID_PUSH_AUDIENCE");
        if (!sender.configured()) throw new IllegalStateException("PUSH_NOT_CONFIGURED");

        List<PushDevice> targets = "all".equals(a) ? devices.findAll() : devices.findByPlatform(a);
        List<String> ids = targets.stream().map(PushDevice::getClientId).toList();
        Map<String, String> payload = new LinkedHashMap<>();
        payload.put("link", l);

        PushCampaign campaign = new PushCampaign();
        campaign.setTitle(t);
        campaign.setBody(b);
        campaign.setLink(l);
        campaign.setAudience(a);
        campaign.setDevices(ids.size());
        campaign.setSentAt(LocalDateTime.now());
        int accepted = 0;
        try {
            for (int i = 0; i < ids.size(); i += BATCH) {
                accepted += sender.send(ids.subList(i, Math.min(ids.size(), i + BATCH)), t, b, payload);
            }
        } catch (Exception e) {
            campaign.setError(String.valueOf(e.getMessage()).substring(0, Math.min(300, String.valueOf(e.getMessage()).length())));
        }
        campaign.setAccepted(accepted);
        return campaigns.save(campaign);
    }
}
