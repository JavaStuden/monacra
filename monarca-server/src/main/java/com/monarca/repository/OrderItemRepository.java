package com.monarca.repository;

import com.monarca.entity.OrderItem;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.stereotype.Repository;

import java.util.List;

@Repository
public interface OrderItemRepository extends JpaRepository<OrderItem, Long> {
    List<OrderItem> findByOrderId(String orderId);

    @Query("select item.productId, sum(item.qty) from OrderItem item join item.order purchaseOrder "
            + "where purchaseOrder.paymentStatus = 'paid' group by item.productId")
    List<Object[]> findPaidSalesCounts();
}
