package com.monarca.entity;

import jakarta.persistence.*;

import java.time.LocalDateTime;

/** A phone with the Monarca app that can receive push notifications (uni-push 2.0 client id). */
@Entity
@Table(name = "push_device", indexes = @Index(name = "idx_push_device_client", columnList = "clientId", unique = true))
public class PushDevice {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false, length = 128)
    private String clientId;

    @Column(length = 16)
    private String platform; // ios, android

    @Column(length = 8)
    private String language; // ar, en

    private Integer versionCode;

    private LocalDateTime createdAt;

    private LocalDateTime lastSeenAt;

    public Long getId() { return id; }
    public String getClientId() { return clientId; }
    public void setClientId(String clientId) { this.clientId = clientId; }
    public String getPlatform() { return platform; }
    public void setPlatform(String platform) { this.platform = platform; }
    public String getLanguage() { return language; }
    public void setLanguage(String language) { this.language = language; }
    public Integer getVersionCode() { return versionCode; }
    public void setVersionCode(Integer versionCode) { this.versionCode = versionCode; }
    public LocalDateTime getCreatedAt() { return createdAt; }
    public void setCreatedAt(LocalDateTime createdAt) { this.createdAt = createdAt; }
    public LocalDateTime getLastSeenAt() { return lastSeenAt; }
    public void setLastSeenAt(LocalDateTime lastSeenAt) { this.lastSeenAt = lastSeenAt; }
}
