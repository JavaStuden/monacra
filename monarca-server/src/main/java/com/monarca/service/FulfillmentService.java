package com.monarca.service;

import com.monarca.dto.CartLineDTO;
import com.monarca.dto.DeliveryGroupDTO;
import com.monarca.dto.QuoteResponse;
import com.monarca.entity.Coupon;
import com.monarca.entity.Product;
import com.monarca.repository.CouponRepository;
import com.monarca.repository.ProductRepository;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.*;
import java.time.LocalDateTime;

@Service
public class FulfillmentService {

    private static final BigDecimal INTERNATIONAL_USD_PER_KG = new BigDecimal("9.50");

    private final ProductRepository productRepository;
    private final CouponRepository couponRepository;

    @Value("${monarca.shipping.standard-fee:4.00}")
    private BigDecimal standardShippingFee;

    @Value("${monarca.shipping.free-shipping-threshold:75.00}")
    private BigDecimal freeShippingThreshold;

    public FulfillmentService(ProductRepository productRepository, CouponRepository couponRepository) {
        this.productRepository = productRepository;
        this.couponRepository = couponRepository;
    }

    /**
     * Calculate cart checkout quote and fulfillment sourcing delivery groups (v4.7.0 contract)
     */
    public QuoteResponse calculateQuote(List<CartLineDTO> items, String couponCode) {
        QuoteResponse response = new QuoteResponse();
        if (items == null || items.isEmpty()) {
            response.setSubtotal(BigDecimal.ZERO);
            response.setDiscount(BigDecimal.ZERO);
            response.setShippingFee(BigDecimal.ZERO);
            response.setTotal(BigDecimal.ZERO);
            response.setDeliveryGroups(Collections.emptyList());
            response.setCodEligible(false);
            response.setCodReason("يلزم اختيار قطعة واحدة على الأقل.");
            return response;
        }

        BigDecimal subtotal = BigDecimal.ZERO;
        BigDecimal iraqSubtotal = BigDecimal.ZERO;
        long chinaWeightGrams = 0;
        int iraqCount = 0;
        int chinaCount = 0;
        Map<String, Integer> requestedStock = new HashMap<>();

        for (CartLineDTO line : items) {
            Product p = productRepository.findByIdAndDeletedAtIsNull(line.getProductId())
                    .orElseThrow(() -> new IllegalArgumentException("Product not found: " + line.getProductId()));
            int qty = line.getQty() == null ? 1 : line.getQty();
            if (qty < 1 || qty > 99) throw new IllegalArgumentException("INVALID_QUANTITY");
            boolean hasOptionCatalog = p.getColors() != null && p.getSizes() != null;
            if (hasOptionCatalog && (line.getColor() == null || line.getSize() == null
                    || !csv(p.getColors()).contains(line.getColor())
                    || !csv(p.getSizes()).contains(line.getSize())
                    || line.getSize().equals(p.getUnavailableSize()))) {
                throw new IllegalArgumentException("INVALID_PRODUCT_VARIANT");
            }
            if (ProductStock.hasVariantStock(p)) {
                String key = p.getId() + "|" + ProductStock.key(line.getColor(), line.getSize());
                int totalRequested = requestedStock.merge(key, qty, Integer::sum);
                Integer available = ProductStock.available(p, line.getColor(), line.getSize());
                if (available != null && available < totalRequested) {
                    throw new IllegalArgumentException("INSUFFICIENT_VARIANT_STOCK");
                }
            } else if (p.getStock() != null) {
                String key = String.valueOf(p.getId());
                int totalRequested = requestedStock.merge(key, qty, Integer::sum);
                if (p.getStock() < totalRequested) {
                    throw new IllegalArgumentException("INSUFFICIENT_STOCK");
                }
            }
            BigDecimal linePrice = p.getPrice().multiply(BigDecimal.valueOf(qty));
            subtotal = subtotal.add(linePrice);

            if ("china".equalsIgnoreCase(p.getFulfillmentSource())) {
                Integer weight = p.getShippingWeightGrams();
                if (weight == null || weight <= 0) {
                    throw new IllegalArgumentException("INTERNATIONAL_SHIPPING_UNAVAILABLE");
                }
                chinaCount += qty;
                chinaWeightGrams += (long) weight * qty;
            } else {
                iraqCount += qty;
                iraqSubtotal = iraqSubtotal.add(linePrice);
            }
        }

        subtotal = subtotal.setScale(2, RoundingMode.HALF_UP);
        response.setSubtotal(subtotal);

        // Coupon discount calculation (M10: 10% off for subtotal >= 40 USD)
        BigDecimal discount = BigDecimal.ZERO;
        String appliedCoupon = null;
        if (couponCode != null && !couponCode.trim().isEmpty()) {
            String code = couponCode.trim().toUpperCase();
            Optional<Coupon> opt = couponRepository.findByCodeAndActiveTrue(code);
            if (opt.isPresent()) {
                Coupon c = opt.get();
                if (Boolean.TRUE.equals(c.getActive())
                        && (c.getExpiresAt() == null || c.getExpiresAt().isAfter(LocalDateTime.now()))
                        && subtotal.compareTo(c.getMinSpend()) >= 0) {
                    discount = subtotal.multiply(BigDecimal.valueOf(c.getDiscountPercent()))
                            .divide(BigDecimal.valueOf(100), 2, RoundingMode.HALF_UP);
                    appliedCoupon = c.getCode();
                }
            }
        }
        response.setDiscount(discount);
        response.setAppliedCoupon(appliedCoupon);

        BigDecimal localFee = iraqSubtotal.signum() > 0 && iraqSubtotal.compareTo(freeShippingThreshold) < 0
                ? standardShippingFee : BigDecimal.ZERO;
        BigDecimal internationalFee = INTERNATIONAL_USD_PER_KG.multiply(BigDecimal.valueOf(chinaWeightGrams, 3))
                .setScale(2, RoundingMode.HALF_UP);
        BigDecimal shippingFee = localFee.add(internationalFee);
        response.setShippingFee(shippingFee);

        // Total = Subtotal - Discount + Shipping Fee
        BigDecimal total = subtotal.subtract(discount).add(shippingFee).setScale(2, RoundingMode.HALF_UP);
        response.setTotal(total);

        // Sourcing fulfillment groups
        List<DeliveryGroupDTO> groups = new ArrayList<>();
        if (iraqCount > 0) {
            groups.add(new DeliveryGroupDTO(
                    "iraq",
                    "توصيل سريع",
                    "٣–٤ أيام",
                    3,
                    4,
                    iraqCount,
                    false
            ));
        }
        if (chinaCount > 0) {
            groups.add(new DeliveryGroupDTO(
                    "china",
                    "شحن دولي",
                    "١٥–٢٠ يوماً",
                    15,
                    20,
                    chinaCount,
                    false
            ));
        }
        response.setDeliveryGroups(groups);

        response.setCodEligible(false);
        response.setCodReason("الدفع الإلكتروني بالبطاقة مطلوب.");

        return response;
    }

    private static List<String> csv(String value) {
        if (value == null || value.isBlank()) return List.of();
        return Arrays.stream(value.split(",")).map(String::trim).filter(s -> !s.isEmpty()).toList();
    }
}
