package com.pegandhire.bookings;

import com.pegandhire.accounts.ActivityLog;
import com.pegandhire.accounts.ShopTime;
import com.pegandhire.catalogue.Stock;
import com.pegandhire.shared.CurrentStaff;
import com.pegandhire.shared.Refused;
import java.time.LocalDateTime;
import java.time.OffsetDateTime;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import java.util.function.Supplier;
import org.springframework.context.event.EventListener;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.dao.OptimisticLockingFailureException;
import org.springframework.dao.PessimisticLockingFailureException;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionTemplate;

/** Reserves units. Every change of a booking happens here, in one transaction. */
@Service
class Bookings {

    static final int HOLD_MINUTES = 15;

    enum State {
        HELD, CONFIRMED, CANCELLED
    }

    /** One item that is wanted. Without a unit, any free one will do. */
    record Wanted(UUID modelId, UUID unitId) {
    }

    /** The unit is empty once a booking is cancelled, because it is free again. */
    record Item(UUID modelId, String modelName, String unitId, String unitCode) {
    }

    record HoldView(UUID id, LocalDateTime startsAt, LocalDateTime endsAt, LocalDateTime keptUntil,
            List<Item> items) {
    }

    record BookingView(UUID id, int number, State state, LocalDateTime startsAt, LocalDateTime endsAt,
            String note, long version, Customers.CustomerView customer, List<Item> items) {
    }

    private record Row(UUID id, State state, OffsetDateTime startsAt, long version) {
    }

    private record FreeUnit(UUID id, String code) {
    }

    private record Details(UUID id, Integer number, State state, LocalDateTime startsAt, LocalDateTime endsAt,
            LocalDateTime expiresAt, String note, long version, UUID customerId) {
    }

    private final JdbcClient jdbc;
    private final TransactionTemplate transaction;
    private final Stock stock;
    private final ShopTime shopTime;
    private final Customers customers;
    private final ActivityLog activity;

    Bookings(JdbcClient jdbc, TransactionTemplate transaction, Stock stock, ShopTime shopTime,
            Customers customers, ActivityLog activity) {
        this.jdbc = jdbc;
        this.transaction = transaction;
        this.stock = stock;
        this.shopTime = shopTime;
        this.customers = customers;
        this.activity = activity;
    }

    /**
     * Keeps the items for a short time. The browser chooses the id, so sending
     * the same request again replaces the hold and never makes a second one.
     */
    HoldView hold(CurrentStaff staff, UUID id, LocalDateTime start, LocalDateTime end, List<Wanted> items) {
        return reserving(() -> {
            ZoneId zone = shopTime.zone(staff);
            OffsetDateTime from = ShopTime.moment(start, zone, "startsAt");
            OffsetDateTime to = ShopTime.moment(end, zone, "endsAt");
            checkTimes(from, to, zone, null);
            Optional<Row> existing = lock(staff, id);
            if (existing.isEmpty()) {
                jdbc.sql("""
                        insert into booking (id, shop_id, state, starts_at, ends_at, expires_at, created_by)
                        values (?, ?, 'HELD', ?, ?, now() + make_interval(mins => ?), ?)""")
                        .params(id, staff.shopId(), from, to, HOLD_MINUTES, staff.staffId()).update();
            } else if (existing.get().state() == State.HELD) {
                jdbc.sql("""
                        update booking set starts_at = ?, ends_at = ?,
                               expires_at = now() + make_interval(mins => ?)
                        where shop_id = ? and id = ?""")
                        .params(from, to, HOLD_MINUTES, staff.shopId(), id).update();
            } else {
                throw new Refused(HttpStatus.CONFLICT, null, "This booking has already been made.");
            }
            reserve(staff, id, from, to, items);
            Details saved = details(staff, id, zone);
            return new HoldView(id, saved.startsAt(), saved.endsAt(), saved.expiresAt(), items(staff, id));
        });
    }

    void release(CurrentStaff staff, UUID id) {
        transaction.executeWithoutResult(status -> jdbc.sql(
                "delete from booking where shop_id = ? and id = ? and state = 'HELD'")
                .params(staff.shopId(), id).update());
    }

    /** Turns a hold into a booking. Asking twice gives the same booking. */
    BookingView confirm(CurrentStaff staff, UUID holdId, UUID customerId, Customers.Details newCustomer,
            String note) {
        return transaction.execute(status -> {
            // An expired hold still counts here if nobody has needed the items since.
            Row hold = lock(staff, holdId).orElseThrow(() -> new Refused(HttpStatus.CONFLICT, null,
                    "The items were kept for " + HOLD_MINUTES + " minutes and are free again. "
                            + "Go back and choose them once more."));
            if (hold.state() != State.HELD) {
                return get(staff, holdId);
            }
            UUID customer = customerId != null ? customers.existing(staff, customerId)
                    : customers.add(staff, newCustomer);
            int number = jdbc.sql("""
                    update shop set last_booking_number = last_booking_number + 1
                    where id = ? returning last_booking_number""")
                    .param(staff.shopId()).query(Integer.class).single();
            jdbc.sql("""
                    update booking set state = 'CONFIRMED', number = ?, customer_id = ?, note = ?,
                           expires_at = null, version = version + 1
                    where shop_id = ? and id = ?""")
                    .params(number, customer, note, staff.shopId(), holdId).update();
            activity.record(staff, "booking.made", "#" + number);
            return get(staff, holdId);
        });
    }

    BookingView change(CurrentStaff staff, UUID id, long version, LocalDateTime start, LocalDateTime end,
            List<Wanted> items, String note) {
        return reserving(() -> {
            Row booking = lockForChange(staff, id, version);
            ZoneId zone = shopTime.zone(staff);
            OffsetDateTime from = ShopTime.moment(start, zone, "startsAt");
            OffsetDateTime to = ShopTime.moment(end, zone, "endsAt");
            checkTimes(from, to, zone, booking.startsAt());
            jdbc.sql("""
                    update booking set starts_at = ?, ends_at = ?, note = ?, version = version + 1
                    where shop_id = ? and id = ?""")
                    .params(from, to, note, staff.shopId(), id).update();
            reserve(staff, id, from, to, items);
            BookingView saved = get(staff, id);
            activity.record(staff, "booking.changed", "#" + saved.number());
            return saved;
        });
    }

    BookingView cancel(CurrentStaff staff, UUID id, long version) {
        return transaction.execute(status -> {
            lockForChange(staff, id, version);
            jdbc.sql("""
                    update booking set state = 'CANCELLED', version = version + 1
                    where shop_id = ? and id = ?""")
                    .params(staff.shopId(), id).update();
            jdbc.sql("""
                    delete from unit_calendar c using booking_line l
                    where c.shop_id = ? and l.shop_id = c.shop_id and l.id = c.booking_line_id
                      and l.booking_id = ?""")
                    .params(staff.shopId(), id).update();
            BookingView saved = get(staff, id);
            activity.record(staff, "booking.cancelled", "#" + saved.number());
            return saved;
        });
    }

    BookingView find(CurrentStaff staff, UUID id) {
        return transaction.execute(status -> get(staff, id));
    }

    /** A unit with work ahead of it cannot be retired. The model's lock settles a race. */
    @EventListener
    void beforeUnitLeaves(Stock.UnitLeavesService leaving) {
        jdbc.sql("select id from equipment_model where shop_id = ? and id = ? for no key update")
                .params(leaving.shopId(), leaving.modelId()).query(UUID.class).single();
        boolean needed = jdbc.sql("""
                select exists (
                    select 1 from unit_calendar c
                    join booking_line l on l.shop_id = c.shop_id and l.id = c.booking_line_id
                    join booking b on b.shop_id = l.shop_id and b.id = l.booking_id
                    where c.shop_id = ? and c.unit_id = ? and upper(c.period) > now()
                      and (b.state <> 'HELD' or b.expires_at > now()))""")
                .params(leaving.shopId(), leaving.unitId()).query(Boolean.class).single();
        if (needed) {
            throw new Refused(HttpStatus.CONFLICT, "serviceState",
                    leaving.code() + " is still booked. Move or cancel its bookings first.");
        }
    }

    private void reserve(CurrentStaff staff, UUID id, OffsetDateTime from, OffsetDateTime to,
            List<Wanted> items) {
        Map<UUID, Stock.Model> models = stock.lock(staff, items.stream().map(Wanted::modelId).toList());
        // A rule in the database cannot look at the clock, so old holds are removed here.
        // One that another booking is already removing is skipped.
        jdbc.sql("""
                delete from booking where id in (
                    select id from booking where shop_id = ? and state = 'HELD' and expires_at < now() and id <> ?
                    for update skip locked)""")
                .params(staff.shopId(), id).update();
        jdbc.sql("delete from booking_line where shop_id = ? and booking_id = ?")
                .params(staff.shopId(), id).update();
        for (Stock.Model model : models.values()) {
            List<Wanted> wanted = items.stream().filter(item -> item.modelId().equals(model.id())).toList();
            choose(model, wanted, freeUnits(staff, model, from, to))
                    .forEach(unit -> keep(staff, id, model, unit, from, to));
        }
    }

    private static List<UUID> choose(Stock.Model model, List<Wanted> wanted,
            List<FreeUnit> free) {
        List<FreeUnit> left = new ArrayList<>(free);
        List<UUID> chosen = new ArrayList<>();
        for (Wanted item : wanted) {
            if (item.unitId() != null) {
                if (!left.removeIf(unit -> unit.id().equals(item.unitId()))) {
                    throw new Refused(HttpStatus.CONFLICT, "items",
                            "The " + model.name() + " you chose is not free then. Choose another, or any free one.");
                }
                chosen.add(item.unitId());
            }
        }
        long any = wanted.stream().filter(item -> item.unitId() == null).count();
        if (any > left.size()) {
            throw new Refused(HttpStatus.CONFLICT, "items", free.isEmpty()
                    ? "No " + model.name() + " is free then."
                    : "Only " + free.size() + " of " + model.name() + " can be booked then.");
        }
        left.stream().limit(any).map(FreeUnit::id).forEach(chosen::add);
        return chosen;
    }

    private List<FreeUnit> freeUnits(CurrentStaff staff, Stock.Model model, OffsetDateTime from,
            OffsetDateTime to) {
        return jdbc.sql("""
                select u.id, u.code from unit u
                where u.shop_id = :shop and u.model_id = :model and u.service_state = 'IN_SERVICE'
                  and not exists (
                    select 1 from unit_calendar c
                    join booking_line l on l.shop_id = c.shop_id and l.id = c.booking_line_id
                    join booking b on b.shop_id = l.shop_id and b.id = l.booking_id
                    where c.unit_id = u.id
                      and c.period && tstzrange(:from, :to + make_interval(mins => :prep))
                      and (b.state <> 'HELD' or b.expires_at > now()))
                order by u.code""")
                .param("shop", staff.shopId()).param("model", model.id())
                .param("from", from).param("to", to).param("prep", model.prepMinutes())
                .query(FreeUnit.class).list();
    }

    private void keep(CurrentStaff staff, UUID bookingId, Stock.Model model, UUID unitId,
            OffsetDateTime from, OffsetDateTime to) {
        UUID line = UUID.randomUUID();
        jdbc.sql("""
                insert into booking_line (id, shop_id, booking_id, model_id, model_name)
                values (?, ?, ?, ?, ?)""")
                .params(line, staff.shopId(), bookingId, model.id(), model.name()).update();
        jdbc.sql("""
                insert into unit_calendar (shop_id, unit_id, booking_line_id, period)
                values (?, ?, ?, tstzrange(?, ? + make_interval(mins => ?)))""")
                .params(staff.shopId(), unitId, line, from, to, model.prepMinutes()).update();
    }

    /**
     * The lock already stops two people from choosing the same unit. If the
     * database still refuses, the choice is made again with what is left.
     */
    private <T> T reserving(Supplier<T> work) {
        for (int tries = 1; ; tries++) {
            try {
                return transaction.execute(status -> work.get());
            } catch (PessimisticLockingFailureException | DataIntegrityViolationException problem) {
                if (tries == 3 || !worthAnotherTry(problem)) {
                    throw problem;
                }
            }
        }
    }

    private static boolean worthAnotherTry(RuntimeException problem) {
        if (problem instanceof DataIntegrityViolationException broken) {
            String message = String.valueOf(broken.getMostSpecificCause().getMessage());
            return message.contains("\"unit_calendar_no_overlap\"") || message.contains("\"booking_pkey\"");
        }
        return true;
    }

    private static void checkTimes(OffsetDateTime from, OffsetDateTime to, ZoneId zone, OffsetDateTime before) {
        if (!from.isBefore(to)) {
            throw new Refused(HttpStatus.BAD_REQUEST, "endsAt", "The return must be after the collection.");
        }
        if (to.isAfter(from.plusDays(366))) {
            throw new Refused(HttpStatus.BAD_REQUEST, "endsAt", "A booking can last up to one year.");
        }
        var now = OffsetDateTime.now(zone);
        boolean moved = before == null || !before.isEqual(from);
        if (moved && from.isBefore(now.toLocalDate().atStartOfDay(zone).toOffsetDateTime())) {
            throw new Refused(HttpStatus.BAD_REQUEST, "startsAt", "This day has passed. Choose today or later.");
        }
        if (from.isAfter(now.plusYears(3))) {
            throw new Refused(HttpStatus.BAD_REQUEST, "startsAt", "Choose a day in the next three years.");
        }
    }

    private Optional<Row> lock(CurrentStaff staff, UUID id) {
        return jdbc.sql("select id, state, starts_at, version from booking where shop_id = ? and id = ? for update")
                .params(staff.shopId(), id).query(Row.class).optional();
    }

    private Row lockForChange(CurrentStaff staff, UUID id, long version) {
        Row booking = lock(staff, id).filter(row -> row.state() != State.HELD).orElseThrow(Refused::notFound);
        if (booking.version() != version) {
            throw new OptimisticLockingFailureException("Changed since it was read");
        }
        if (booking.state() != State.CONFIRMED) {
            throw new Refused(HttpStatus.CONFLICT, null, "This booking is cancelled, so it cannot be changed.");
        }
        return booking;
    }

    private BookingView get(CurrentStaff staff, UUID id) {
        Details saved = details(staff, id, shopTime.zone(staff));
        if (saved.state() == State.HELD) {
            throw Refused.notFound();
        }
        return new BookingView(id, saved.number(), saved.state(), saved.startsAt(), saved.endsAt(), saved.note(),
                saved.version(), customers.get(staff, saved.customerId()), items(staff, id));
    }

    private Details details(CurrentStaff staff, UUID id, ZoneId zone) {
        return jdbc.sql("""
                select id, number, state, starts_at at time zone :zone as starts_at,
                       ends_at at time zone :zone as ends_at, expires_at at time zone :zone as expires_at,
                       note, version, customer_id
                from booking where shop_id = :shop and id = :id""")
                .param("zone", zone.getId()).param("shop", staff.shopId()).param("id", id)
                .query(Details.class).optional().orElseThrow(Refused::notFound);
    }

    private List<Item> items(CurrentStaff staff, UUID id) {
        return jdbc.sql("""
                select l.model_id, l.model_name, coalesce(u.id::text, '') as unit_id,
                       coalesce(u.code, '') as unit_code
                from booking_line l
                left join unit_calendar c on c.shop_id = l.shop_id and c.booking_line_id = l.id
                left join unit u on u.shop_id = c.shop_id and u.id = c.unit_id
                where l.shop_id = ? and l.booking_id = ?""")
                .params(staff.shopId(), id).query(Item.class).list().stream()
                .sorted(Comparator.comparing(Item::modelName).thenComparing(Item::unitCode)).toList();
    }
}
