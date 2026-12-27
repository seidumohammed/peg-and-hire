package com.pegandhire.catalogue;

import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.Id;
import jakarta.persistence.Version;
import java.util.UUID;

/** One physical item, such as DRL-014. */
@Entity
class Unit {

    enum ServiceState {
        IN_SERVICE, RETIRED, LOST
    }

    @Id
    private UUID id;
    private UUID shopId;
    private UUID modelId;
    private String code;
    private String serialNumber;
    @Enumerated(EnumType.STRING)
    private ServiceState serviceState;
    @Version
    private Long version;

    protected Unit() {
    }

    Unit(UUID shopId, UUID modelId) {
        this.id = UUID.randomUUID();
        this.shopId = shopId;
        this.modelId = modelId;
    }

    void describe(String newCode, String newSerialNumber, ServiceState newState) {
        this.code = newCode;
        this.serialNumber = newSerialNumber;
        this.serviceState = newState;
    }

    UUID id() {
        return id;
    }

    UUID modelId() {
        return modelId;
    }

    String code() {
        return code;
    }

    String serialNumber() {
        return serialNumber;
    }

    ServiceState serviceState() {
        return serviceState;
    }

    long version() {
        return version;
    }
}
