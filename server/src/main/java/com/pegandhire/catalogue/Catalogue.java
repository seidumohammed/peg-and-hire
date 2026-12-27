package com.pegandhire.catalogue;

import com.pegandhire.accounts.ActivityLog;
import com.pegandhire.shared.CurrentStaff;
import com.pegandhire.shared.Refused;
import java.util.List;
import java.util.Locale;
import java.util.UUID;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.dao.OptimisticLockingFailureException;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Adds and changes equipment. Every change is recorded with the person who made it. */
@Service
class Catalogue {

    record ModelSummary(UUID id, String name, long unitsInService, long unitsTotal) {
    }

    record UnitView(UUID id, String code, String serialNumber, Unit.ServiceState serviceState, long version) {
    }

    record ModelView(UUID id, String name, String description, int prepMinutes, long depositMinor,
            long version, List<UnitView> units) {
    }

    private final EquipmentModels models;
    private final Units units;
    private final JdbcClient jdbc;
    private final ActivityLog activity;
    private final ApplicationEventPublisher events;

    Catalogue(EquipmentModels models, Units units, JdbcClient jdbc, ActivityLog activity,
            ApplicationEventPublisher events) {
        this.models = models;
        this.units = units;
        this.jdbc = jdbc;
        this.activity = activity;
        this.events = events;
    }

    @Transactional(readOnly = true)
    public List<ModelSummary> list(CurrentStaff staff) {
        return jdbc.sql("""
                select m.id, m.name,
                       count(u.id) filter (where u.service_state = 'IN_SERVICE') as units_in_service,
                       count(u.id) as units_total
                from equipment_model m
                left join unit u on u.shop_id = m.shop_id and u.model_id = m.id
                where m.shop_id = ?
                group by m.id, m.name order by lower(m.name)""")
                .param(staff.shopId()).query(ModelSummary.class).list();
    }

    @Transactional(readOnly = true)
    public ModelView get(CurrentStaff staff, UUID id) {
        return view(staff, model(staff, id));
    }

    @Transactional
    public ModelView addModel(CurrentStaff staff, String name, String description, int prepMinutes,
            long depositMinor) {
        var model = new EquipmentModel(staff.shopId());
        model.describe(name, description, prepMinutes, depositMinor);
        models.saveAndFlush(model);
        activity.record(staff, "equipment.added", name);
        return view(staff, model);
    }

    @Transactional
    public ModelView changeModel(CurrentStaff staff, UUID id, long version, String name, String description,
            int prepMinutes, long depositMinor) {
        EquipmentModel model = model(staff, id);
        checkVersion(model.version(), version);
        model.describe(name, description, prepMinutes, depositMinor);
        models.saveAndFlush(model);
        activity.record(staff, "equipment.changed", name);
        return view(staff, model);
    }

    @Transactional
    public UnitView addUnit(CurrentStaff staff, UUID modelId, String code, String serialNumber) {
        model(staff, modelId);
        var unit = new Unit(staff.shopId(), modelId);
        unit.describe(clean(code), serialNumber, Unit.ServiceState.IN_SERVICE);
        units.saveAndFlush(unit);
        activity.record(staff, "unit.added", unit.code());
        return view(unit);
    }

    @Transactional
    public UnitView changeUnit(CurrentStaff staff, UUID id, long version, String code, String serialNumber,
            Unit.ServiceState state) {
        Unit unit = units.findByShopIdAndId(staff.shopId(), id).orElseThrow(Refused::notFound);
        checkVersion(unit.version(), version);
        if (state != Unit.ServiceState.IN_SERVICE && unit.serviceState() == Unit.ServiceState.IN_SERVICE) {
            events.publishEvent(new Stock.UnitLeavesService(staff.shopId(), unit.modelId(), id, unit.code()));
        }
        unit.describe(clean(code), serialNumber, state);
        units.saveAndFlush(unit);
        activity.record(staff, "unit.changed", unit.code());
        return view(unit);
    }

    private EquipmentModel model(CurrentStaff staff, UUID id) {
        return models.findByShopIdAndId(staff.shopId(), id).orElseThrow(Refused::notFound);
    }

    private ModelView view(CurrentStaff staff, EquipmentModel model) {
        return new ModelView(model.id(), model.name(), model.description(), model.prepMinutes(),
                model.depositMinor(), model.version(),
                units.findByShopIdAndModelIdOrderByCode(staff.shopId(), model.id()).stream()
                        .map(Catalogue::view).toList());
    }

    private static UnitView view(Unit unit) {
        return new UnitView(unit.id(), unit.code(), unit.serialNumber(), unit.serviceState(), unit.version());
    }

    private static void checkVersion(long saved, long seen) {
        if (saved != seen) {
            throw new OptimisticLockingFailureException("Changed since it was read");
        }
    }

    private static String clean(String code) {
        return code.strip().toUpperCase(Locale.ROOT);
    }
}
