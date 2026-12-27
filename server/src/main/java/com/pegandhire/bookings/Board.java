package com.pegandhire.bookings;

import com.pegandhire.accounts.ShopTime;
import com.pegandhire.shared.CurrentStaff;
import com.pegandhire.shared.Role;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.OffsetDateTime;
import java.time.ZoneId;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Questions about the calendar. Nothing here changes a booking. */
@Service
class Board {

    static final int PAGE = 50;

    enum Show {
        COMING, EARLIER, CANCELLED
    }

    record BoardUnit(UUID id, String code) {
    }

    record BoardModel(UUID id, String name, List<BoardUnit> units) {
    }

    /** One hire on the board. Being prepared lasts from the end until it is ready. */
    record Tag(UUID unitId, UUID bookingId, boolean held, String customer, LocalDateTime startsAt,
            LocalDateTime endsAt, LocalDateTime readyAt) {
    }

    record BoardView(LocalDate from, int days, LocalDateTime now, int goingOutToday, int comingBackToday,
            List<BoardModel> models, List<Tag> tags) {
    }

    record FreeUnit(UUID id, String code) {
    }

    record FreeModel(UUID id, String name, long unitsInService, List<FreeUnit> free) {
    }

    record BookingRow(UUID id, int number, Bookings.State state, LocalDateTime startsAt, LocalDateTime endsAt,
            String customer, String items) {
    }

    record BookingPage(List<BookingRow> bookings, boolean more) {
    }

    private record UnitRow(UUID modelId, String modelName, UUID unitId, String code) {
    }

    private record FreeRow(UUID modelId, String modelName, UUID unitId, String code, boolean free) {
    }

    private record Today(int goingOut, int comingBack) {
    }

    private final JdbcClient jdbc;
    private final ShopTime shopTime;

    Board(JdbcClient jdbc, ShopTime shopTime) {
        this.jdbc = jdbc;
        this.shopTime = shopTime;
    }

    @Transactional(readOnly = true)
    public BoardView board(CurrentStaff staff, LocalDate wantedFrom, int days) {
        ZoneId zone = shopTime.zone(staff);
        LocalDate today = LocalDate.now(zone);
        LocalDate from = wantedFrom == null ? today : wantedFrom;
        OffsetDateTime start = startOf(from, zone);
        OffsetDateTime end = startOf(from.plusDays(days), zone);

        List<Tag> tags = jdbc.sql("""
                select c.unit_id, b.id as booking_id, b.state = 'HELD' as held,
                       case when :names then coalesce(p.name, '') else '' end as customer,
                       b.starts_at at time zone :zone as starts_at, b.ends_at at time zone :zone as ends_at,
                       upper(c.period) at time zone :zone as ready_at
                from unit_calendar c
                join booking_line l on l.shop_id = c.shop_id and l.id = c.booking_line_id
                join booking b on b.shop_id = l.shop_id and b.id = l.booking_id
                left join customer p on p.shop_id = b.shop_id and p.id = b.customer_id
                where c.shop_id = :shop and c.period && tstzrange(:start, :end)
                  and (b.state <> 'HELD' or b.expires_at > now())
                order by b.starts_at""")
                .param("names", staff.role() != Role.WORKSHOP).param("zone", zone.getId())
                .param("shop", staff.shopId()).param("start", start).param("end", end)
                .query(Tag.class).list();

        // A unit that has left the shop still shows while old bookings are on the page.
        List<UnitRow> units = jdbc.sql("""
                select m.id as model_id, m.name as model_name, u.id as unit_id, u.code
                from unit u join equipment_model m on m.shop_id = u.shop_id and m.id = u.model_id
                where u.shop_id = :shop and (u.service_state = 'IN_SERVICE' or exists (
                    select 1 from unit_calendar c
                    where c.unit_id = u.id and c.period && tstzrange(:start, :end)))
                order by lower(m.name), m.id, u.code""")
                .param("shop", staff.shopId()).param("start", start).param("end", end)
                .query(UnitRow.class).list();
        Map<UUID, BoardModel> models = new LinkedHashMap<>();
        for (UnitRow row : units) {
            models.computeIfAbsent(row.modelId(), id -> new BoardModel(id, row.modelName(),
                    new ArrayList<>())).units().add(new BoardUnit(row.unitId(), row.code()));
        }

        Today counts = jdbc.sql("""
                select count(*) filter (where starts_at >= :start and starts_at < :end) as going_out,
                       count(*) filter (where ends_at >= :start and ends_at < :end) as coming_back
                from booking where shop_id = :shop and state = 'CONFIRMED'
                  and ((starts_at >= :start and starts_at < :end) or (ends_at >= :start and ends_at < :end))""")
                .param("shop", staff.shopId()).param("start", startOf(today, zone))
                .param("end", startOf(today.plusDays(1), zone)).query(Today.class).single();
        return new BoardView(from, days, LocalDateTime.now(zone).withNano(0), counts.goingOut(),
                counts.comingBack(), List.copyOf(models.values()), tags);
    }

    /** What is free for the whole time, with the preparation after it. One booking can be left out. */
    @Transactional(readOnly = true)
    public List<FreeModel> free(CurrentStaff staff, LocalDateTime from, LocalDateTime to, UUID except) {
        ZoneId zone = shopTime.zone(staff);
        List<FreeRow> rows = jdbc.sql("""
                select m.id as model_id, m.name as model_name, u.id as unit_id, u.code, not exists (
                    select 1 from unit_calendar c
                    join booking_line l on l.shop_id = c.shop_id and l.id = c.booking_line_id
                    join booking b on b.shop_id = l.shop_id and b.id = l.booking_id
                    where c.unit_id = u.id and b.id <> :except
                      and c.period && tstzrange(:from, :to + make_interval(mins => m.prep_minutes))
                      and (b.state <> 'HELD' or b.expires_at > now())) as free
                from unit u join equipment_model m on m.shop_id = u.shop_id and m.id = u.model_id
                where u.shop_id = :shop and u.service_state = 'IN_SERVICE'
                order by lower(m.name), m.id, u.code""")
                .param("shop", staff.shopId()).param("except", except == null ? new UUID(0, 0) : except)
                .param("from", ShopTime.moment(from, zone, "startsAt"))
                .param("to", ShopTime.moment(to, zone, "endsAt")).query(FreeRow.class).list();
        Map<UUID, List<FreeRow>> byModel = new LinkedHashMap<>();
        rows.forEach(row -> byModel.computeIfAbsent(row.modelId(), id -> new ArrayList<>()).add(row));
        return byModel.values().stream().map(units -> new FreeModel(units.getFirst().modelId(),
                units.getFirst().modelName(), units.size(), units.stream().filter(FreeRow::free)
                        .map(unit -> new FreeUnit(unit.unitId(), unit.code())).toList())).toList();
    }

    /** Continues after the last booking that was shown, so new bookings do not shift the pages. */
    @Transactional(readOnly = true)
    public BookingPage list(CurrentStaff staff, Show show, String search, UUID after) {
        ZoneId zone = shopTime.zone(staff);
        boolean soonestFirst = show == Show.COMING;
        String which = switch (show) {
            case COMING -> "b.state = 'CONFIRMED' and b.ends_at >= now()";
            case EARLIER -> "b.state = 'CONFIRMED' and b.ends_at < now()";
            case CANCELLED -> "b.state = 'CANCELLED'";
        };
        String next = after == null ? "" : " and (b.starts_at, b.id) " + (soonestFirst ? ">" : "<")
                + " (select starts_at, id from booking where shop_id = :shop and id = :after)";
        String order = soonestFirst ? "asc" : "desc";
        var query = jdbc.sql("""
                select b.id, b.number, b.state, b.starts_at at time zone :zone as starts_at,
                       b.ends_at at time zone :zone as ends_at, p.name as customer,
                       (select string_agg(case when g.many > 1 then g.many || ' × ' else '' end || g.model_name,
                                          ', ' order by g.model_name)
                        from (select l.model_name, count(*) as many from booking_line l
                              where l.shop_id = b.shop_id and l.booking_id = b.id group by l.model_name) g) as items
                from booking b join customer p on p.shop_id = b.shop_id and p.id = b.customer_id
                where b.shop_id = :shop and (:search = '' or strpos(lower(p.name), lower(:search)) > 0
                      or strpos(p.phone, :search) > 0 or b.number::text = ltrim(:search, '#'))
                  and """ + " " + which + next + " order by b.starts_at " + order + ", b.id " + order
                + " limit " + (PAGE + 1))
                .param("zone", zone.getId()).param("shop", staff.shopId()).param("search", search);
        if (after != null) {
            query = query.param("after", after);
        }
        List<BookingRow> rows = query.query(BookingRow.class).list();
        return new BookingPage(rows.stream().limit(PAGE).toList(), rows.size() > PAGE);
    }

    private static OffsetDateTime startOf(LocalDate day, ZoneId zone) {
        return day.atStartOfDay(zone).toInstant().atOffset(ZoneOffset.UTC);
    }
}
