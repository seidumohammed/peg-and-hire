package com.pegandhire.catalogue;

import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

interface Units extends JpaRepository<Unit, UUID> {

    Optional<Unit> findByShopIdAndId(UUID shopId, UUID id);

    List<Unit> findByShopIdAndModelIdOrderByCode(UUID shopId, UUID modelId);
}
