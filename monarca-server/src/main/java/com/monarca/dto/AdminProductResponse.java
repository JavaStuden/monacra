package com.monarca.dto;

import com.fasterxml.jackson.annotation.JsonUnwrapped;
import com.monarca.entity.Product;

import java.math.BigDecimal;

public final class AdminProductResponse {
    @JsonUnwrapped
    private final Product product;

    public AdminProductResponse(Product product) {
        this.product = product;
    }

    public String getSupplierPlatform() { return product.getSupplierPlatform(); }
    public String getSupplierUrl() { return product.getSupplierUrl(); }
    public String getSupplierName() { return product.getSupplierName(); }
    public BigDecimal getSupplierPriceCny() { return product.getSupplierPriceCny(); }
    public String getSupplierNotes() { return product.getSupplierNotes(); }
}
