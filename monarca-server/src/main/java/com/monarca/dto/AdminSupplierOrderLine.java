package com.monarca.dto;

import com.monarca.entity.OrderItem;
import com.monarca.entity.Product;

import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;

public record AdminSupplierOrderLine(
        Long productId,
        String productName,
        String productImageUrl,
        String color,
        String size,
        Integer qty,
        BigDecimal unitPrice,
        String fulfillmentSource,
        String supplierPlatform,
        String supplierUrl,
        String supplierName,
        BigDecimal supplierPriceCny,
        String supplierNotes
) {
    public static AdminSupplierOrderLine from(OrderItem item, Product currentProduct) {
        String image = item.getProductImageUrl();
        String platform = item.getSupplierPlatform();
        String url = item.getSupplierUrl();
        String shop = item.getSupplierName();
        BigDecimal supplierPrice = item.getSupplierPriceCny();
        String notes = item.getSupplierNotes();

        if (currentProduct != null && !item.isSupplierSnapshotCaptured()) {
            if (image == null) image = imageForColor(currentProduct, item.getColor());
            if (platform == null) platform = currentProduct.getSupplierPlatform();
            if (url == null) url = currentProduct.getSupplierUrl();
            if (shop == null) shop = currentProduct.getSupplierName();
            if (supplierPrice == null) supplierPrice = currentProduct.getSupplierPriceCny();
            if (notes == null) notes = currentProduct.getSupplierNotes();
        }

        return new AdminSupplierOrderLine(
                item.getProductId(),
                item.getProductName(),
                image,
                item.getColor(),
                item.getSize(),
                item.getQty(),
                item.getUnitPrice(),
                item.getFulfillmentSource(),
                platform,
                url,
                shop,
                supplierPrice,
                notes);
    }

    private static String imageForColor(Product product, String color) {
        List<String> images = product.getImageUrls();
        Map<String, String> assignments = product.getImageColors();
        if (color != null && assignments != null) {
            List<String> colorImages = new ArrayList<>();
            for (String image : images) {
                if (color.equals(assignments.get(image))) colorImages.add(image);
            }
            if (!colorImages.isEmpty()) return colorImages.getFirst();
        }
        return images.isEmpty() ? null : images.getFirst();
    }
}
