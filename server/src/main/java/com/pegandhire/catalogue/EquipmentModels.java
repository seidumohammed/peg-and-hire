package com.pegandhire.catalogue;

import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

interface EquipmentModels extends JpaRepository<EquipmentModel, UUID> {

    Optional<EquipmentModel> findByShopIdAndId(UUID shopId, UUID id);
}
