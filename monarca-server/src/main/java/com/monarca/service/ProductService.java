package com.monarca.service;

import com.monarca.entity.Product;
import com.monarca.entity.ProductColorOption;
import com.monarca.dto.PublicProductResponse;
import com.monarca.repository.OrderItemRepository;
import com.monarca.repository.ProductRepository;
import org.springframework.stereotype.Service;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.List;
import java.util.HashMap;
import java.util.Map;
import java.util.stream.Collectors;

@Service
public class ProductService {

    private final ProductRepository productRepository;
    private final OrderItemRepository orderItemRepository;

    public ProductService(ProductRepository productRepository, OrderItemRepository orderItemRepository) {
        this.productRepository = productRepository;
        this.orderItemRepository = orderItemRepository;
    }

    public List<Product> getAll() {
        return productRepository.findAllByDeletedAtIsNull();
    }

    public Product getById(Long id) {
        return productRepository.findByIdAndDeletedAtIsNull(id).orElse(null);
    }

    public record FeedEntry(Long id, String gender, String category, String subCategory, String fulfillmentSource,
                            LocalDateTime createdAt, LocalDateTime updatedAt, Long viewCount, long salesCount) {}

    public List<FeedEntry> feedIndex(String gender) {
        Map<Long, Long> sales = paidSalesCounts();
        return productRepository.findFeedRows(gender).stream().map(row -> {
            boolean international = "china".equals(row.getFulfillmentSource()) || "preorder".equals(row.getFulfillment());
            return new FeedEntry(row.getId(), row.getGender(), row.getCategory(), row.getSubCategory(), international ? "china" : "iraq",
                    row.getCreatedAt(), row.getUpdatedAt(), row.getViewCount(), sales.getOrDefault(row.getId(), 0L));
        }).toList();
    }

    public List<PublicProductResponse> productsByIds(List<Long> ids) {
        Map<Long, Long> sales = paidSalesCounts();
        return productRepository.findByIdInAndDeletedAtIsNull(ids).stream()
                .map(product -> PublicProductResponse.from(product, sales.getOrDefault(product.getId(), 0L)))
                .toList();
    }

    // The filter and search screens need one cover photo and the sellable combinations.
    public record Listing(Long id, String name, String enName, String gender, String category, String subCategory,
                          BigDecimal price, BigDecimal oldPrice, String imageUrl, Integer imgIndex, String keywords,
                          String material, String fabric, String colors, List<ProductColorOption> colorOptions,
                          String sizes, String unavailableSize, Integer stock, Map<String, Integer> variantStock,
                          String fulfillment, String fulfillmentSource) {}

    public List<Listing> listingsByIds(List<Long> ids) {
        return productRepository.findByIdInAndDeletedAtIsNull(ids).stream().map(p -> {
            List<String> photos = p.getImageUrls();
            return new Listing(p.getId(), p.getName(), p.getEnName(), p.getGender(), p.getCategory(),
                    p.getSubCategory(), p.getPrice(), p.getOldPrice(), photos.isEmpty() ? null : photos.getFirst(),
                    p.getImgIndex(), p.getKeywords(), p.getMaterial(), p.getFabric(), p.getColors(), p.getColorOptions(),
                    p.getSizes(), p.getUnavailableSize(), p.getStock(), p.getVariantStock(), p.getFulfillment(),
                    p.getFulfillmentSource());
        }).toList();
    }

    public boolean recordView(Long id) {
        return productRepository.incrementViewCount(id) == 1;
    }

    public Map<Long, Long> paidSalesCounts() {
        Map<Long, Long> counts = new HashMap<>();
        for (Object[] row : orderItemRepository.findPaidSalesCounts()) {
            if (row[0] instanceof Number productId && row[1] instanceof Number quantity) {
                counts.put(productId.longValue(), quantity.longValue());
            }
        }
        return counts;
    }

    public List<Product> filter(String category, String source, BigDecimal minPrice, BigDecimal maxPrice, String query, String sort) {
        return filter(category, source, minPrice, maxPrice, query, sort, null);
    }

    public List<Product> filter(String category, String source, BigDecimal minPrice, BigDecimal maxPrice, String query, String sort, String gender) {
        if (gender != null && !"all".equals(gender) && !Audience.DEPARTMENTS.contains(gender)
                && !Audience.PRODUCT_GENDERS.contains(gender)) {
            throw new IllegalArgumentException("INVALID_PRODUCT_GENDER");
        }
        List<Product> list = getAll();

        return list.stream()
                .filter(p -> {
                    String audience = Audience.of(p.getGender());
                    if (gender != null && !"all".equals(gender)) {
                        boolean shown = Audience.DEPARTMENTS.contains(gender)
                                ? Audience.inDepartment(gender, audience)
                                : gender.equals(audience);
                        if (!shown) return false;
                    }
                    if (category != null && !category.isEmpty() && !"all".equalsIgnoreCase(category)) {
                        if ("offers".equalsIgnoreCase(category)) {
                            if (p.getOldPrice() == null) return false;
                        } else if (!category.equalsIgnoreCase(p.getCategory())) {
                            return false;
                        }
                    }
                    if (source != null && !source.isEmpty() && !"all".equalsIgnoreCase(source)) {
                        if (!source.equalsIgnoreCase(p.getFulfillmentSource())) {
                            return false;
                        }
                    }
                    if (minPrice != null && p.getPrice().compareTo(minPrice) < 0) {
                        return false;
                    }
                    if (maxPrice != null && p.getPrice().compareTo(maxPrice) > 0) {
                        return false;
                    }
                    if (query != null && !query.trim().isEmpty()) {
                        String q = query.trim().toLowerCase();
                        String all = (p.getName() + " " + p.getEnName() + " " + p.getKeywords() + " " + p.getMaterial()).toLowerCase();
                        if (!all.contains(q)) return false;
                    }
                    return true;
                })
                .sorted((a, b) -> {
                    if ("low".equalsIgnoreCase(sort)) {
                        int byPrice = a.getPrice().compareTo(b.getPrice());
                        return byPrice == 0 ? newestFirst(a, b) : byPrice;
                    } else if ("high".equalsIgnoreCase(sort)) {
                        int byPrice = b.getPrice().compareTo(a.getPrice());
                        return byPrice == 0 ? newestFirst(a, b) : byPrice;
                    }
                    return newestFirst(a, b);
                })
                .collect(Collectors.toList());
    }

    private static int newestFirst(Product left, Product right) {
        LocalDateTime leftUpdated = left.getUpdatedAt();
        LocalDateTime rightUpdated = right.getUpdatedAt();
        if (leftUpdated != null && rightUpdated != null) {
            int byUpdateTime = rightUpdated.compareTo(leftUpdated);
            if (byUpdateTime != 0) return byUpdateTime;
        } else if (leftUpdated != null) {
            return -1;
        } else if (rightUpdated != null) {
            return 1;
        }
        return right.getId().compareTo(left.getId());
    }

    public Product save(Product product) {
        return productRepository.save(product);
    }

    public void delete(Long id) {
        productRepository.markDeleted(id, LocalDateTime.now());
    }
}
