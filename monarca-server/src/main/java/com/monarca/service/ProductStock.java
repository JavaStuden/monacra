package com.monarca.service;

import com.monarca.entity.Product;

import java.util.LinkedHashMap;
import java.util.Map;

public final class ProductStock {
    private ProductStock() {}

    public static String key(String color, String size) {
        return String.valueOf(color) + "|" + String.valueOf(size);
    }

    public static boolean hasVariantStock(Product product) {
        return product.getVariantStock() != null && !product.getVariantStock().isEmpty();
    }

    public static Integer available(Product product, String color, String size) {
        if (!hasVariantStock(product)) return product.getStock();
        return product.getVariantStock().getOrDefault(key(color, size), 0);
    }

    public static void setVariantStock(Product product, Map<String, Integer> variantStock) {
        if (variantStock == null) {
            product.setVariantStock(null);
            return;
        }
        product.setVariantStock(new LinkedHashMap<>(variantStock));
        long total = variantStock.values().stream().mapToLong(Integer::longValue).sum();
        if (total > Integer.MAX_VALUE) throw new IllegalArgumentException("INVALID_PRODUCT_VARIANT_STOCK");
        product.setStock((int) total);
    }

    public static boolean change(Product product, String color, String size, int delta) {
        if (hasVariantStock(product)) {
            String key = key(color, size);
            Map<String, Integer> stock = new LinkedHashMap<>(product.getVariantStock());
            int current = stock.getOrDefault(key, 0);
            if (delta < 0 && current < -delta) return false;
            stock.put(key, current + delta);
            setVariantStock(product, stock);
            return true;
        }
        Integer stock = product.getStock();
        if (stock == null) return true;
        if (delta < 0 && stock < -delta) return false;
        product.setStock(stock + delta);
        return true;
    }
}
