package com.pegandhire;

import org.junit.jupiter.api.Test;
import org.springframework.modulith.core.ApplicationModules;

/** Fails when one module uses another without permission. */
class ModulesTest {

    @Test
    void modulesOnlyUseWhatTheyMay() {
        ApplicationModules.of(PegAndHireApplication.class).verify();
    }
}
