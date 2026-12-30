package com.monarca.dto;

import com.monarca.entity.Product;
import com.monarca.entity.ProductColorOption;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Map;

public record PublicProductResponse(
        Long id,
        String name,
        String enName,
        String category,
        String gender,
        String subCategory,
        String material,
        String fabric,
        String care,
        String measure,
        BigDecimal price,
        BigDecimal oldPrice,
        Integer imgIndex,
        String imageUrl,
        String videoUrl,
        String sizeChartUrl,
        List<ProductColorOption> colorOptions,
        List<String> imageUrls,
        Map<String, String> imageColors,
        String colors,
        String sizes,
        String unavailableSize,
        Integer stock,
        Map<String, Integer> variantStock,
        String fulfillment,
        String fulfillmentSource,
        Integer shippingWeightGrams,
        String badge,
        String keywords,
        LocalDateTime updatedAt,
        LocalDateTime createdAt,
        long viewCount,
        long salesCount
) {
    public static PublicProductResponse from(Product product, long salesCount) {
        return new PublicProductResponse(
                product.getId(),
                product.getName(),
                product.getEnName(),
                product.getCategory(),
                product.getGender(),
                product.getSubCategory(),
                product.getMaterial(),
                product.getFabric(),
                product.getCare(),
                product.getMeasure(),
                product.getPrice(),
                product.getOldPrice(),
                product.getImgIndex(),
                product.getImageUrl(),
                product.getVideoUrl(),
                product.getSizeChartUrl(),
                product.getColorOptions(),
                product.getImageUrls(),
                product.getImageColors(),
                product.getColors(),
                product.getSizes(),
                product.getUnavailableSize(),
                product.getStock(),
                product.getVariantStock(),
                product.getFulfillment(),
                product.getFulfillmentSource(),
                product.getShippingWeightGrams(),
                product.getBadge(),
                product.getKeywords(),
                product.getUpdatedAt(),
                product.getCreatedAt(),
                product.getViewCount(),
                salesCount);
    }
}
