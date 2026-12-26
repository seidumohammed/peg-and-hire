package com.pegandhire.catalogue;

import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Version;
import java.util.UUID;

/** What a customer chooses, such as "18V hammer drill". */
@Entity
class EquipmentModel {

    @Id
    private UUID id;
    private UUID shopId;
    private String name;
    private String description;
    private int prepMinutes;
    private long depositMinor;
    @Version
    private Long version;

    protected EquipmentModel() {
    }

    EquipmentModel(UUID shopId) {
        this.id = UUID.randomUUID();
        this.shopId = shopId;
    }

    void describe(String newName, String newDescription, int newPrepMinutes, long newDepositMinor) {
        this.name = newName;
        this.description = newDescription;
        this.prepMinutes = newPrepMinutes;
        this.depositMinor = newDepositMinor;
    }

    UUID id() {
        return id;
    }

    String name() {
        return name;
    }

    String description() {
        return description;
    }

    int prepMinutes() {
        return prepMinutes;
    }

    long depositMinor() {
        return depositMinor;
    }

    long version() {
        return version;
    }
}
