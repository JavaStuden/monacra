package com.monarca.service;

import com.monarca.dto.CartLineDTO;
import com.monarca.dto.QuoteResponse;
import com.monarca.entity.Product;
import com.monarca.repository.CouponRepository;
import com.monarca.repository.ProductRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.test.util.ReflectionTestUtils;

import java.math.BigDecimal;
import java.util.List;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class FulfillmentServiceTest {
    @Mock private ProductRepository productRepository;
    @Mock private CouponRepository couponRepository;

    private FulfillmentService fulfillmentService;

    @BeforeEach
    void setUp() {
        fulfillmentService = new FulfillmentService(productRepository, couponRepository);
        ReflectionTestUtils.setField(fulfillmentService, "standardShippingFee", new BigDecimal("4.00"));
        ReflectionTestUtils.setField(fulfillmentService, "freeShippingThreshold", new BigDecimal("75.00"));
    }

    @Test
    void internationalShippingUsesWeightAtNineFiftyUsdPerKilogram() {
        when(productRepository.findByIdAndDeletedAtIsNull(401L)).thenReturn(Optional.of(product(
                401L, "4.74", "china", 100)));

        QuoteResponse quote = fulfillmentService.calculateQuote(List.of(line(401L)), "");

        assertMoney("0.95", quote.getShippingFee());
        assertMoney("5.69", quote.getTotal());
    }

    @Test
    void mixedCartChargesLocalDeliveryAndInternationalWeightSeparately() {
        when(productRepository.findByIdAndDeletedAtIsNull(1L)).thenReturn(Optional.of(product(
                1L, "80.00", "iraq", null)));
        when(productRepository.findByIdAndDeletedAtIsNull(401L)).thenReturn(Optional.of(product(
                401L, "4.74", "china", 100)));

        QuoteResponse quote = fulfillmentService.calculateQuote(List.of(line(1L), line(401L)), "");

        assertMoney("0.95", quote.getShippingFee());
        assertMoney("85.69", quote.getTotal());
    }

    @Test
    void internationalProductWithoutWeightCannotReceiveAnUnverifiedShippingQuote() {
        when(productRepository.findByIdAndDeletedAtIsNull(18L)).thenReturn(Optional.of(product(
                18L, "120.00", "china", null)));

        IllegalArgumentException error = assertThrows(IllegalArgumentException.class,
                () -> fulfillmentService.calculateQuote(List.of(line(18L)), ""));

        assertEquals("INTERNATIONAL_SHIPPING_UNAVAILABLE", error.getMessage());
    }

    private static Product product(Long id, String price, String source, Integer weightGrams) {
        Product product = new Product();
        product.setId(id);
        product.setPrice(new BigDecimal(price));
        product.setFulfillmentSource(source);
        product.setShippingWeightGrams(weightGrams);
        return product;
    }

    private static CartLineDTO line(Long productId) {
        return new CartLineDTO(productId, "black", "M", 1);
    }

    private static void assertMoney(String expected, BigDecimal actual) {
        assertEquals(0, new BigDecimal(expected).compareTo(actual));
    }
}
