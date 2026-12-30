package com.monarca.entity;

import com.fasterxml.jackson.annotation.JsonIgnore;
import com.fasterxml.jackson.annotation.JsonProperty;
import com.fasterxml.jackson.annotation.JsonSetter;
import jakarta.persistence.*;
import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.List;
import java.util.LinkedHashMap;
import java.util.Map;

@Entity
@Table(name = "products")
public class Product {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false, length = 100)
    private String name;

    @Column(length = 100)
    private String enName;

    @Column(length = 50)
    private String category; // clothes, shoes, bags, accessories

    @Column(length = 10)
    private String gender; // women, men, unisex; null is the legacy women's catalogue

    @Column(length = 50)
    private String subCategory; // shirts, jackets, heels, etc.

    @Column(length = 200)
    private String material;

    @Column(length = 500)
    private String fabric;

    @Column(length = 500)
    private String care;

    @Column(length = 2000)
    private String measure;

    @Column(nullable = false, precision = 10, scale = 2)
    private BigDecimal price; // USD

    @Column(precision = 10, scale = 2)
    private BigDecimal oldPrice; // USD

    private Integer imgIndex;

    @Column(length = 100)
    private String imageUrl;

    @JsonProperty(access = JsonProperty.Access.READ_ONLY)
    @Column(length = 100)
    private String videoUrl;

    @JsonProperty(access = JsonProperty.Access.READ_ONLY)
    @Column(length = 100)
    private String sizeChartUrl;

    @Convert(converter = ProductColorOptionsConverter.class)
    @Column(length = 8000)
    private List<ProductColorOption> colorOptions;

    @Column(length = 768)
    private String galleryImagePaths;

    @Convert(converter = ProductImageColorsConverter.class)
    @Column(length = 1200)
    private Map<String, String> imageColors;

    @JsonIgnore
    @Column(updatable = false)
    private LocalDateTime deletedAt;

    private LocalDateTime updatedAt;

    @Column(updatable = false)
    private LocalDateTime createdAt;

    @JsonIgnore
    @Column
    private Long viewCount = 0L;

    @Column(length = 512)
    private String colors; // Comma separated: brown,black

    @Column(length = 512)
    private String sizes; // Comma separated: S,M,L,XL or 37,38,39,40,41

    @Column(length = 20)
    private String unavailableSize; // e.g. "40" or "XL"

    private Integer stock;

    @Convert(converter = ProductVariantStockConverter.class)
    @Column(length = 32000)
    private Map<String, Integer> variantStock;

    @Transient
    @JsonIgnore
    private boolean variantStockProvided;

    @Column(length = 50)
    private String fulfillment; // in_stock or preorder

    @Column(length = 20, nullable = false)
    private String fulfillmentSource; // iraq or china

    private Integer shippingWeightGrams;

    @Column(length = 50)
    private String badge;

    @Column(length = 500)
    private String keywords;

    @Column(length = 20)
    private String supplierPlatform;

    @Column(length = 2048)
    private String supplierUrl;

    @Column(length = 200)
    private String supplierName;

    @Column(precision = 10, scale = 2)
    private BigDecimal supplierPriceCny;

    @Column(length = 2000)
    private String supplierNotes;

    @Transient
    @JsonIgnore
    private boolean supplierFieldsProvided;

    public Product() {}

    @PrePersist
    protected void onCreate() {
        LocalDateTime now = LocalDateTime.now();
        if (createdAt == null) createdAt = now;
        if (updatedAt == null) updatedAt = now;
        if (viewCount == null) viewCount = 0L;
    }

    @PreUpdate
    protected void onUpdate() {
        updatedAt = LocalDateTime.now();
    }

    public Long getId() { return id; }
    public void setId(Long id) { this.id = id; }

    public LocalDateTime getUpdatedAt() { return updatedAt; }
    public void setUpdatedAt(LocalDateTime updatedAt) { this.updatedAt = updatedAt; }
    public LocalDateTime getCreatedAt() { return createdAt; }
    public void setCreatedAt(LocalDateTime createdAt) { this.createdAt = createdAt; }
    public Long getViewCount() { return viewCount == null ? 0L : viewCount; }

    public String getName() { return name; }
    public void setName(String name) { this.name = name; }

    public String getEnName() { return enName; }
    public void setEnName(String enName) { this.enName = enName; }

    public String getCategory() { return category; }
    public void setCategory(String category) { this.category = category; }

    public String getGender() { return gender; }
    public void setGender(String gender) { this.gender = gender; }

    public String getSubCategory() { return subCategory; }
    public void setSubCategory(String subCategory) { this.subCategory = subCategory; }

    public String getMaterial() { return material; }
    public void setMaterial(String material) { this.material = material; }

    public String getFabric() { return fabric; }
    public void setFabric(String fabric) { this.fabric = fabric; }

    public String getCare() { return care; }
    public void setCare(String care) { this.care = care; }

    public String getMeasure() { return measure; }
    public void setMeasure(String measure) { this.measure = measure; }

    public BigDecimal getPrice() { return price; }
    public void setPrice(BigDecimal price) { this.price = price; }

    public BigDecimal getOldPrice() { return oldPrice; }
    public void setOldPrice(BigDecimal oldPrice) { this.oldPrice = oldPrice; }

    public Integer getImgIndex() { return imgIndex; }
    public void setImgIndex(Integer imgIndex) { this.imgIndex = imgIndex; }

    public String getImageUrl() { return imageUrl; }

    public String getVideoUrl() { return videoUrl; }
    public void setVideoUrl(String videoUrl) { this.videoUrl = videoUrl; }

    public String getSizeChartUrl() { return sizeChartUrl; }
    public void setSizeChartUrl(String sizeChartUrl) { this.sizeChartUrl = sizeChartUrl; }
    public List<ProductColorOption> getColorOptions() { return colorOptions; }
    public void setColorOptions(List<ProductColorOption> options) { colorOptions = options == null ? null : new java.util.ArrayList<>(options); }

    public List<String> getImageUrls() {
        if (galleryImagePaths != null && !galleryImagePaths.isEmpty()) {
            return List.of(galleryImagePaths.split(","));
        }
        return imageUrl == null || imageUrl.isBlank() ? List.of() : List.of(imageUrl);
    }

    public void replaceImages(List<String> orderedImages) {
        imageUrl = orderedImages.isEmpty() ? null : orderedImages.getFirst();
        galleryImagePaths = orderedImages.isEmpty() ? null : String.join(",", orderedImages);
        if (imageColors != null) imageColors.keySet().retainAll(orderedImages);
    }

    public Map<String, String> getImageColors() { return imageColors; }
    public void setImageColors(Map<String, String> imageColors) {
        this.imageColors = imageColors == null ? null : new LinkedHashMap<>(imageColors);
    }

    public String getColors() { return colors; }
    public void setColors(String colors) { this.colors = colors; }

    public String getSizes() { return sizes; }
    public void setSizes(String sizes) { this.sizes = sizes; }

    public String getUnavailableSize() { return unavailableSize; }
    public void setUnavailableSize(String unavailableSize) { this.unavailableSize = unavailableSize; }

    public Integer getStock() { return stock; }
    public void setStock(Integer stock) { this.stock = stock; }

    public Map<String, Integer> getVariantStock() {
        return variantStock;
    }

    public void setVariantStock(Map<String, Integer> variantStock) {
        variantStockProvided = true;
        this.variantStock = variantStock == null ? null : new LinkedHashMap<>(variantStock);
    }

    @JsonIgnore
    public boolean isVariantStockProvided() { return variantStockProvided; }

    public String getFulfillment() { return fulfillment; }
    public void setFulfillment(String fulfillment) { this.fulfillment = fulfillment; }

    public String getFulfillmentSource() { return fulfillmentSource; }
    public void setFulfillmentSource(String fulfillmentSource) { this.fulfillmentSource = fulfillmentSource; }

    public Integer getShippingWeightGrams() { return shippingWeightGrams; }
    public void setShippingWeightGrams(Integer shippingWeightGrams) { this.shippingWeightGrams = shippingWeightGrams; }

    public String getBadge() { return badge; }
    public void setBadge(String badge) { this.badge = badge; }

    public String getKeywords() { return keywords; }
    public void setKeywords(String keywords) { this.keywords = keywords; }

    @JsonProperty(access = JsonProperty.Access.WRITE_ONLY)
    public String getSupplierPlatform() { return supplierPlatform; }
    public void setSupplierPlatform(String supplierPlatform) { supplierFieldsProvided = true; this.supplierPlatform = supplierPlatform; }

    @JsonProperty(access = JsonProperty.Access.WRITE_ONLY)
    public String getSupplierUrl() { return supplierUrl; }
    public void setSupplierUrl(String supplierUrl) { supplierFieldsProvided = true; this.supplierUrl = supplierUrl; }

    @JsonProperty(access = JsonProperty.Access.WRITE_ONLY)
    public String getSupplierName() { return supplierName; }
    public void setSupplierName(String supplierName) { supplierFieldsProvided = true; this.supplierName = supplierName; }

    @JsonProperty(access = JsonProperty.Access.WRITE_ONLY)
    public BigDecimal getSupplierPriceCny() { return supplierPriceCny; }
    public void setSupplierPriceCny(BigDecimal supplierPriceCny) { supplierFieldsProvided = true; this.supplierPriceCny = supplierPriceCny; }

    @JsonProperty(access = JsonProperty.Access.WRITE_ONLY)
    public String getSupplierNotes() { return supplierNotes; }
    public void setSupplierNotes(String supplierNotes) { supplierFieldsProvided = true; this.supplierNotes = supplierNotes; }

    @JsonIgnore
    public boolean isSupplierFieldsProvided() { return supplierFieldsProvided; }
}
