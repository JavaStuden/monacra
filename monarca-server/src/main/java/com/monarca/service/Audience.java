package com.monarca.service;

import java.util.Set;

/**
 * Which storefront department a product belongs to.
 * Product.gender is women, men, unisex (both adult departments), or one of the kids'
 * groups girls, boys, baby, which together make the "kids" department.
 */
public final class Audience {
    public static final Set<String> KIDS_GROUPS = Set.of("girls", "boys", "baby");
    public static final Set<String> DEPARTMENTS = Set.of("women", "men", "kids");
    public static final Set<String> PRODUCT_GENDERS = Set.of("women", "men", "unisex", "girls", "boys", "baby");

    private Audience() {}

    public static String of(String productGender) {
        return productGender == null ? "women" : productGender;
    }

    /** True when a product with this gender is shown in the department (women, men or kids). */
    public static boolean inDepartment(String department, String productGender) {
        String g = of(productGender);
        if ("kids".equals(department)) return KIDS_GROUPS.contains(g);
        return department.equals(g) || "unisex".equals(g);
    }
}
