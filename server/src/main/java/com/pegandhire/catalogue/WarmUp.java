package com.pegandhire.catalogue;

import java.util.UUID;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.stereotype.Component;

/**
 * Runs each saved query once while the server starts. Java loads and prepares
 * this code on first use, which took several seconds on a busy computer. The
 * server only reports itself ready afterwards, so no customer waits for it.
 */
@Component
class WarmUp implements ApplicationRunner {

    private final EquipmentModels models;
    private final Units units;

    WarmUp(EquipmentModels models, Units units) {
        this.models = models;
        this.units = units;
    }

    @Override
    public void run(ApplicationArguments arguments) {
        UUID nobody = new UUID(0, 0);
        models.findByShopIdAndId(nobody, nobody);
        units.findByShopIdAndId(nobody, nobody);
        units.findByShopIdAndModelIdOrderByCode(nobody, nobody);
    }
}
