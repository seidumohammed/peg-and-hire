package com.pegandhire.shared;

import java.util.UUID;
import java.util.function.Supplier;

/**
 * Says which shop the current work belongs to. It is always set from outside.
 * Looking up the signed-in person here would load the session, which starts a
 * transaction, which would ask this class again.
 */
public final class ShopContext {

    private static final ThreadLocal<UUID> CHOSEN = new ThreadLocal<>();

    private ShopContext() {
    }

    static UUID currentOrNull() {
        return CHOSEN.get();
    }

    static void set(UUID shopId) {
        CHOSEN.set(shopId);
    }

    static void clear() {
        CHOSEN.remove();
    }

    /** Runs work for one shop. Start transactions inside it. */
    public static <T> T callAs(UUID shopId, Supplier<T> work) {
        UUID before = CHOSEN.get();
        CHOSEN.set(shopId);
        try {
            return work.get();
        } finally {
            if (before == null) {
                CHOSEN.remove();
            } else {
                CHOSEN.set(before);
            }
        }
    }
}
