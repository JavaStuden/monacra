package com.monarca.repository;

import com.monarca.entity.Product;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;

@Repository
public interface ProductRepository extends JpaRepository<Product, Long> {
    List<Product> findAllByDeletedAtIsNull();

    Optional<Product> findByIdAndDeletedAtIsNull(Long id);

    List<Product> findByIdInAndDeletedAtIsNull(List<Long> ids);

    // Keep gallery paths, variant maps and descriptions out of the ranking query.
    interface FeedRow {
        Long getId();
        String getGender();
        String getCategory();
        String getSubCategory();
        String getFulfillmentSource();
        String getFulfillment();
        LocalDateTime getCreatedAt();
        LocalDateTime getUpdatedAt();
        Long getViewCount();
    }

    @Query("""
            select p.id as id, p.gender as gender, p.category as category, p.subCategory as subCategory,
                   p.fulfillmentSource as fulfillmentSource,
                   p.fulfillment as fulfillment, p.createdAt as createdAt, p.updatedAt as updatedAt,
                   p.viewCount as viewCount
            from Product p where p.deletedAt is null
            and (coalesce(p.gender, 'women') = :gender or (p.gender = 'unisex' and :gender <> 'kids')
                 or (:gender = 'kids' and p.gender in ('girls', 'boys', 'baby')))
            order by p.id desc
            """)
    List<FeedRow> findFeedRows(@Param("gender") String gender);

    @Modifying
    @Transactional
    @Query("update Product p set p.deletedAt = :deletedAt where p.id = :id and p.deletedAt is null")
    void markDeleted(@Param("id") Long id, @Param("deletedAt") LocalDateTime deletedAt);

    @Modifying
    @Transactional
    @Query("update Product p set p.viewCount = coalesce(p.viewCount, 0) + 1 where p.id = :id and p.deletedAt is null")
    int incrementViewCount(@Param("id") Long id);

    List<Product> findByCategory(String category);
    long countByCategory(String category);
    List<Product> findByFulfillmentSource(String fulfillmentSource);
    List<Product> findByCategoryAndFulfillmentSource(String category, String fulfillmentSource);
}
