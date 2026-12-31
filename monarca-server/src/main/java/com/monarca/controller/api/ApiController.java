package com.monarca.controller.api;

import com.monarca.common.R;
import com.monarca.dto.CartLineDTO;
import com.monarca.dto.CustomerOrderResponse;
import com.monarca.dto.LoginRequest;
import com.monarca.dto.PlaceOrderRequest;
import com.monarca.dto.ProductCategoryDTO;
import com.monarca.dto.PublicProductResponse;
import com.monarca.dto.QuoteRequest;
import com.monarca.dto.QuoteResponse;
import com.monarca.entity.AppConfig;
import com.monarca.entity.Order;
import com.monarca.entity.ReturnRequest;
import com.monarca.repository.AppConfigRepository;
import com.monarca.service.FulfillmentService;
import com.monarca.service.OrderService;
import com.monarca.service.PhotoSearchService;
import com.monarca.service.ProductService;
import com.monarca.service.CatalogCategoryService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

import java.math.BigDecimal;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1")
@Tag(name = "Client API", description = "Mobile App & Web Client Endpoints")
public class ApiController {

    private final ProductService productService;
    private final PhotoSearchService photoSearchService;
    private final CatalogCategoryService categoryService;
    private final FulfillmentService fulfillmentService;
    private final OrderService orderService;
    private final AppConfigRepository appConfigRepository;

    public ApiController(ProductService productService,
                         PhotoSearchService photoSearchService,
                         CatalogCategoryService categoryService,
                         FulfillmentService fulfillmentService,
                         OrderService orderService,
                         AppConfigRepository appConfigRepository) {
        this.productService = productService;
        this.photoSearchService = photoSearchService;
        this.categoryService = categoryService;
        this.fulfillmentService = fulfillmentService;
        this.orderService = orderService;
        this.appConfigRepository = appConfigRepository;
    }

    @PostMapping(value = "/photo-search", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    @Operation(summary = "Find visually similar products from an uploaded JPG or PNG")
    public R<List<PublicProductResponse>> photoSearch(
            @RequestPart("image") MultipartFile image,
            @RequestParam(defaultValue = "women") String gender,
            @RequestParam(defaultValue = "8") int limit,
            @RequestParam(required = false) String crop) {
        try {
            return R.ok(photoSearchService.search(image, gender, limit, parseCrop(crop)));
        } catch (IllegalArgumentException ex) {
            return R.fail(400, ex.getMessage());
        }
    }

    /** "x,y,width,height" as fractions of the photo, e.g. "0.1,0.2,0.6,0.7"; anything else means the whole photo. */
    static double[] parseCrop(String crop) {
        if (crop == null || crop.isBlank()) return null;
        String[] parts = crop.split(",");
        if (parts.length != 4) return null;
        double[] values = new double[4];
        try {
            for (int i = 0; i < 4; i++) values[i] = Double.parseDouble(parts[i].trim());
        } catch (NumberFormatException e) {
            return null;
        }
        return values;
    }

    @GetMapping("/products")
    @Operation(summary = "Query Product Catalog", description = "Supports filtering by category, source (iraq/china), price range, search query, and sorting")
    public R<List<PublicProductResponse>> getProducts(
            @RequestParam(required = false) String category,
            @RequestParam(required = false) String source,
            @RequestParam(required = false) BigDecimal minPrice,
            @RequestParam(required = false) BigDecimal maxPrice,
            @RequestParam(required = false) String query,
            @RequestParam(required = false) String sort,
            @RequestParam(required = false) String gender) {
        try {
            Map<Long, Long> salesCounts = productService.paidSalesCounts();
            return R.ok(productService.filter(category, source, minPrice, maxPrice, query, sort, gender)
                    .stream().map(product -> PublicProductResponse.from(product,
                            salesCounts.getOrDefault(product.getId(), 0L))).toList());
        } catch (IllegalArgumentException e) {
            return R.fail(400, e.getMessage());
        }
    }

    @GetMapping("/catalog/index")
    public R<List<ProductService.FeedEntry>> feedIndex(@RequestParam String gender) {
        if (!com.monarca.service.Audience.DEPARTMENTS.contains(gender)) return R.fail(400, "INVALID_PRODUCT_GENDER");
        return R.ok(productService.feedIndex(gender));
    }

    @GetMapping("/catalog/items")
    public R<?> catalogItems(@RequestParam List<Long> ids, @RequestParam(defaultValue = "false") boolean brief) {
        if (ids.isEmpty() || ids.size() > 200 || ids.stream().anyMatch(id -> id == null || id <= 0)) {
            return R.fail(400, "INVALID_PRODUCT_IDS");
        }
        if (brief) return R.ok(productService.listingsByIds(ids));
        return R.ok(productService.productsByIds(ids));
    }

    @GetMapping("/categories")
    @Operation(summary = "List active storefront product categories")
    public R<List<ProductCategoryDTO>> getCategories() {
        return R.ok(categoryService.getActive());
    }

    @GetMapping("/products/{id}")
    @Operation(summary = "Get Product Details")
    public R<PublicProductResponse> getProductById(@PathVariable Long id) {
        var p = productService.getById(id);
        if (p == null) {
            return R.fail(404, "Product not found");
        }
        return R.ok(PublicProductResponse.from(p,
                productService.paidSalesCounts().getOrDefault(p.getId(), 0L)));
    }

    @PostMapping("/products/{id}/view")
    @Operation(summary = "Record an anonymous aggregate product detail view")
    public R<Boolean> recordProductView(@PathVariable Long id) {
        return productService.recordView(id) ? R.ok(true) : R.fail(404, "Product not found");
    }

    @PostMapping("/checkout/quote")
    @Operation(summary = "Calculate Checkout Quote & Delivery Groups", description = "Calculates local delivery and weight-based international shipping, discounts and delivery times")
    public R<QuoteResponse> getQuote(@RequestBody QuoteRequest request) {
        try {
            return R.ok(fulfillmentService.calculateQuote(request.getItems(), request.getCouponCode()));
        } catch (IllegalArgumentException e) {
            return R.fail(400, e.getMessage());
        }
    }

    @PostMapping("/orders")
    @Operation(summary = "Place a New Order", description = "Creates an unpaid order snapshot with exact prices and an Iraqi delivery address")
    public R<Order> placeOrder(@RequestBody PlaceOrderRequest request) {
        try {
            Order order = orderService.placeOrder(request);
            return R.ok("Order placed successfully", order);
        } catch (IllegalStateException | IllegalArgumentException e) {
            return R.fail(400, e.getMessage());
        } catch (Exception e) {
            return R.fail(500, "Failed to place order: " + e.getMessage());
        }
    }

    @GetMapping("/orders/{id}")
    @Operation(summary = "Get Order by ID")
    public R<CustomerOrderResponse> getOrder(@PathVariable String id) {
        Order order = orderService.getOrder(id);
        if (order == null) {
            return R.fail(404, "Order not found");
        }
        return R.ok(CustomerOrderResponse.from(order));
    }

    @GetMapping("/orders")
    @Operation(summary = "List customer orders (requires verified customer authentication)")
    public ResponseEntity<R<List<Order>>> listOrders() {
        R<List<Order>> response = R.fail(HttpStatus.UNAUTHORIZED.value(),
                "Order history requires verified customer authentication.");
        return ResponseEntity.status(HttpStatus.UNAUTHORIZED)
                .body(response);
    }

    @PostMapping("/orders/{id}/cancel")
    @Operation(summary = "Cancel an Order")
    public R<Order> cancelOrder(@PathVariable String id, @RequestParam(defaultValue = "Customer requested cancellation") String reason) {
        try {
            Order order = orderService.cancelOrder(id, reason);
            return R.ok("Order cancelled", order);
        } catch (Exception e) {
            return R.fail(400, e.getMessage());
        }
    }

    @PostMapping("/orders/{id}/advance")
    @Operation(summary = "Advance Order Tracking Status (Demo/Simulator Tool)")
    public R<Order> advanceOrderStatus(@PathVariable String id) {
        try {
            Order order = orderService.advanceStatus(id);
            return R.ok("Status advanced to " + order.getStatus(), order);
        } catch (Exception e) {
            return R.fail(400, e.getMessage());
        }
    }

    @PostMapping("/returns")
    @Operation(summary = "Submit a Return/Exchange Request")
    public R<ReturnRequest> submitReturn(
            @RequestParam String orderId,
            @RequestParam Long productId,
            @RequestParam(required = false) String color,
            @RequestParam(required = false) String size,
            @RequestParam(defaultValue = "1") int qty,
            @RequestParam String reason,
            @RequestParam(required = false) String note) {
        try {
            ReturnRequest req = orderService.submitReturn(orderId, productId, color, size, qty, reason, note);
            return R.ok("Return request submitted", req);
        } catch (Exception e) {
            return R.fail(400, e.getMessage());
        }
    }

    @PostMapping("/auth/login")
    @Operation(summary = "Customer Login (Iraq Phone + Demo Code 1234)")
    public R<Map<String, Object>> login(@RequestBody LoginRequest req) {
        if (req.getPhone() == null || req.getPhone().trim().length() < 9) {
            return R.fail("Invalid Iraqi phone number");
        }
        if (!"1234".equals(req.getOtp())) {
            return R.fail("Invalid verification code. Demo code is 1234.");
        }
        Map<String, Object> data = new HashMap<>();
        data.put("phone", req.getPhone().trim());
        data.put("token", "user-token-" + UUID.randomUUID().toString().substring(0, 12));
        data.put("name", "ضيف Monarca");
        return R.ok("Login successful", data);
    }

    @GetMapping("/config")
    @Operation(summary = "Get App System Configurations & WhatsApp Number")
    public R<Map<String, String>> getConfig() {
        Map<String, String> map = new HashMap<>();
        for (AppConfig c : appConfigRepository.findAll()) {
            map.put(c.getKey(), c.getValue());
        }
        return R.ok(map);
    }
}
