package com.monarca.entity;

import com.fasterxml.jackson.annotation.JsonIgnore;
import com.fasterxml.jackson.annotation.JsonProperty;
import jakarta.persistence.*;
import java.math.BigDecimal;

@Entity
@Table(name = "order_items")
public class OrderItem {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "order_id", nullable = false)
    @JsonIgnore
    private Order order;

    private Long productId;

    @Column(length = 100)
    private String productName;

    @Column(length = 50)
    private String color;

    @Column(length = 50)
    private String size;

    private Integer qty;

    @Column(nullable = false, precision = 10, scale = 2)
    private BigDecimal unitPrice;

    private Integer imgIndex;

    @Column(length = 50)
    private String fulfillment;

    @Column(length = 20)
    private String fulfillmentSource; // iraq or china

    @JsonProperty(access = JsonProperty.Access.WRITE_ONLY)
    @Column(length = 100)
    private String productImageUrl;

    @JsonProperty(access = JsonProperty.Access.WRITE_ONLY)
    @Column(length = 20)
    private String supplierPlatform;

    @JsonProperty(access = JsonProperty.Access.WRITE_ONLY)
    @Column(length = 2048)
    private String supplierUrl;

    @JsonProperty(access = JsonProperty.Access.WRITE_ONLY)
    @Column(length = 200)
    private String supplierName;

    @JsonProperty(access = JsonProperty.Access.WRITE_ONLY)
    @Column(precision = 10, scale = 2)
    private BigDecimal supplierPriceCny;

    @JsonProperty(access = JsonProperty.Access.WRITE_ONLY)
    @Column(length = 2000)
    private String supplierNotes;

    @JsonIgnore
    // Historical order rows have NULL in this newly added column.
    private Boolean supplierSnapshotCaptured;

    private Integer minDeliveryDays;
    private Integer maxDeliveryDays;

    public OrderItem() {}

    public Long getId() { return id; }
    public void setId(Long id) { this.id = id; }

    public Order getOrder() { return order; }
    public void setOrder(Order order) { this.order = order; }

    public Long getProductId() { return productId; }
    public void setProductId(Long productId) { this.productId = productId; }

    public String getProductName() { return productName; }
    public void setProductName(String productName) { this.productName = productName; }

    public String getColor() { return color; }
    public void setColor(String color) { this.color = color; }

    public String getSize() { return size; }
    public void setSize(String size) { this.size = size; }

    public Integer getQty() { return qty; }
    public void setQty(Integer qty) { this.qty = qty; }

    public BigDecimal getUnitPrice() { return unitPrice; }
    public void setUnitPrice(BigDecimal unitPrice) { this.unitPrice = unitPrice; }

    public Integer getImgIndex() { return imgIndex; }
    public void setImgIndex(Integer imgIndex) { this.imgIndex = imgIndex; }

    public String getFulfillment() { return fulfillment; }
    public void setFulfillment(String fulfillment) { this.fulfillment = fulfillment; }

    public String getFulfillmentSource() { return fulfillmentSource; }
    public void setFulfillmentSource(String fulfillmentSource) { this.fulfillmentSource = fulfillmentSource; }

    public Integer getMinDeliveryDays() { return minDeliveryDays; }
    public void setMinDeliveryDays(Integer minDeliveryDays) { this.minDeliveryDays = minDeliveryDays; }

    public Integer getMaxDeliveryDays() { return maxDeliveryDays; }
    public void setMaxDeliveryDays(Integer maxDeliveryDays) { this.maxDeliveryDays = maxDeliveryDays; }

    public String getProductImageUrl() { return productImageUrl; }
    public void setProductImageUrl(String productImageUrl) { this.productImageUrl = productImageUrl; }

    public String getSupplierPlatform() { return supplierPlatform; }
    public void setSupplierPlatform(String supplierPlatform) { this.supplierPlatform = supplierPlatform; }

    public String getSupplierUrl() { return supplierUrl; }
    public void setSupplierUrl(String supplierUrl) { this.supplierUrl = supplierUrl; }

    public String getSupplierName() { return supplierName; }
    public void setSupplierName(String supplierName) { this.supplierName = supplierName; }

    public BigDecimal getSupplierPriceCny() { return supplierPriceCny; }
    public void setSupplierPriceCny(BigDecimal supplierPriceCny) { this.supplierPriceCny = supplierPriceCny; }

    public String getSupplierNotes() { return supplierNotes; }
    public void setSupplierNotes(String supplierNotes) { this.supplierNotes = supplierNotes; }

    @JsonIgnore
    public boolean isSupplierSnapshotCaptured() { return Boolean.TRUE.equals(supplierSnapshotCaptured); }

    public void setSupplierSnapshotCaptured(boolean supplierSnapshotCaptured) {
        this.supplierSnapshotCaptured = supplierSnapshotCaptured;
    }
}
