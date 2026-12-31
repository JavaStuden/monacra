package com.monarca.repository;

import com.monarca.entity.PushCampaign;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface PushCampaignRepository extends JpaRepository<PushCampaign, Long> {
    List<PushCampaign> findTop20ByOrderBySentAtDesc();
}
