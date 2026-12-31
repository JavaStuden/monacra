package com.monarca.repository;

import com.monarca.entity.PushDevice;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface PushDeviceRepository extends JpaRepository<PushDevice, Long> {
    Optional<PushDevice> findByClientId(String clientId);
    List<PushDevice> findByPlatform(String platform);
    long countByPlatform(String platform);
}
