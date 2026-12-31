package com.monarca.entity;

import jakarta.persistence.*;

import java.time.LocalDateTime;

/** One notification sent from the admin panel. */
@Entity
@Table(name = "push_campaign")
public class PushCampaign {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(length = 80)
    private String title;

    @Column(length = 300)
    private String body;

    @Column(length = 200)
    private String link;

    @Column(length = 16)
    private String audience;

    private int devices;

    private int accepted;

    @Column(length = 300)
    private String error;

    private LocalDateTime sentAt;

    public Long getId() { return id; }
    public String getTitle() { return title; }
    public void setTitle(String title) { this.title = title; }
    public String getBody() { return body; }
    public void setBody(String body) { this.body = body; }
    public String getLink() { return link; }
    public void setLink(String link) { this.link = link; }
    public String getAudience() { return audience; }
    public void setAudience(String audience) { this.audience = audience; }
    public int getDevices() { return devices; }
    public void setDevices(int devices) { this.devices = devices; }
    public int getAccepted() { return accepted; }
    public void setAccepted(int accepted) { this.accepted = accepted; }
    public String getError() { return error; }
    public void setError(String error) { this.error = error; }
    public LocalDateTime getSentAt() { return sentAt; }
    public void setSentAt(LocalDateTime sentAt) { this.sentAt = sentAt; }
}
