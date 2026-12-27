package com.pegandhire.catalogue;

import com.pegandhire.shared.CurrentStaff;
import com.pegandhire.shared.Refused;
import java.util.Collection;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.UUID;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

/** What other modules may know about equipment while they reserve it. */
@Service
public class Stock {

    public record Model(UUID id, String name, int prepMinutes) {
    }

    /** Announced inside the transaction that retires or loses a unit. A listener may refuse. */
    public record UnitLeavesService(UUID shopId, UUID modelId, UUID unitId, String code) {
    }

    private final JdbcClient jdbc;

    Stock(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    /**
     * Until the transaction ends, nobody else can reserve units of these
     * models. They are always locked in the same order, so two bookings
     * cannot wait for each other forever.
     */
    @Transactional(propagation = Propagation.MANDATORY)
    public Map<UUID, Model> lock(CurrentStaff staff, Collection<UUID> ids) {
        Map<UUID, Model> locked = new LinkedHashMap<>();
        ids.stream().distinct().sorted().forEach(id -> locked.put(id, jdbc.sql("""
                select id, name, prep_minutes from equipment_model
                where shop_id = ? and id = ? for no key update""")
                .params(staff.shopId(), id).query(Model.class).optional().orElseThrow(Refused::notFound)));
        return locked;
    }
}
