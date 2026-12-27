package com.pegandhire;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.OffsetDateTime;
import java.time.ZoneId;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.Callable;
import java.util.concurrent.Executors;
import java.util.stream.IntStream;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.transaction.support.TransactionTemplate;

/** One item is never promised twice, however many people try. */
@ServerTest
class BookingsTest {

    private static final ZoneId LONDON = ZoneId.of("Europe/London");

    @Value("${local.server.port}")
    private int port;
    @Autowired
    private JdbcClient jdbc;
    @Autowired
    private TransactionTemplate transaction;
    private Browser owner;
    private String drill;
    private String unit;
    private LocalDate day;

    @BeforeEach
    void aShopWithOneDrill() {
        jdbc.sql("delete from attempt").update();
        owner = Browser.owner(port);
        drill = owner.addModel("Drill");
        unit = owner.addUnit(drill, "DRL-1").text("id");
        day = LocalDate.now(LONDON).plusDays(10);
    }

    @Test
    void twoHundredRequestsAtOnceForTheLastItemGiveExactlyOneBooking() throws Exception {
        var statuses = allAtOnce(200, i -> hold(newId(), at(9), at(17), i % 2 == 0 ? any(drill) : exact(drill, unit))
                .status());
        assertThat(statuses).filteredOn(status -> status == 200).hasSize(1);
        assertThat(statuses).filteredOn(status -> status == 409).hasSize(199);
    }

    @Test
    void bookingsOfSeveralItemsAtOnceNeverBlockEachOtherOrFail() throws Exception {
        String saw = owner.addModel("Saw");
        for (int i = 2; i <= 4; i++) {
            owner.addUnit(drill, "DRL-" + i);
        }
        for (int i = 1; i <= 4; i++) {
            owner.addUnit(saw, "SAW-" + i);
        }
        var statuses = allAtOnce(60, i -> hold(newId(), at(9), at(17),
                i % 2 == 0 ? List.of(any(drill).getFirst(), any(saw).getFirst())
                        : List.of(any(saw).getFirst(), any(drill).getFirst())).status());
        assertThat(statuses).filteredOn(status -> status == 200).hasSize(4);
        assertThat(statuses).filteredOn(status -> status == 409).hasSize(56);
    }

    @Test
    void theDatabaseItselfRefusesAnOverlapWhenOurCodeIsSkipped() {
        String id = book(at(9), at(17), any(drill)).text("id");
        UUID shop = shopOf(owner);
        assertThatThrownBy(() -> transaction.executeWithoutResult(status -> {
            choose(shop);
            UUID line = UUID.randomUUID();
            jdbc.sql("insert into booking_line (id, shop_id, booking_id, model_id, model_name) values (?, ?, ?, ?, 'x')")
                    .params(line, shop, UUID.fromString(id), UUID.fromString(drill)).update();
            jdbc.sql("insert into unit_calendar (shop_id, unit_id, booking_line_id, period) values (?, ?, ?, tstzrange(?, ?))")
                    .params(shop, UUID.fromString(unit), line, utc(at(16)), utc(at(18))).update();
        })).hasMessageContaining("unit_calendar_no_overlap");
    }

    @Test
    void theWebsiteCannotDeleteARealBooking() {
        book(at(9), at(17), any(drill));
        UUID shop = shopOf(owner);
        transaction.executeWithoutResult(status -> {
            choose(shop);
            assertThat(jdbc.sql("delete from booking").update()).isZero();
        });
    }

    @Test
    void theNextHireWaitsForThePreparationTime() {
        // The drill needs 30 minutes of preparation.
        assertThat(book(at(9), at(12), any(drill)).status()).isEqualTo(201);
        assertThat(hold(newId(), at(12), at(14), any(drill)).status()).isEqualTo(409);
        assertThat(hold(newId(), at(12).plusMinutes(29), at(14), any(drill)).status()).isEqualTo(409);
        assertThat(hold(newId(), at(12).plusMinutes(30), at(14), any(drill)).status()).isEqualTo(200);
        // It also needs those minutes before the booking that starts at 9.
        assertThat(hold(newId(), at(7), at(8).plusMinutes(31), any(drill)).status()).isEqualTo(409);
        assertThat(hold(newId(), at(7), at(8).plusMinutes(30), any(drill)).status()).isEqualTo(200);
    }

    @Test
    void aBookingIsSavedWithItsCustomerAndShownOnTheBoard() {
        var booking = book(at(9), at(17).plusDays(2), any(drill));
        assertThat(booking.status()).isEqualTo(201);
        assertThat(booking.body().path("number").asInt()).isEqualTo(1);
        assertThat(booking.text("startsAt")).startsWith(day + "T09:00");
        assertThat(booking.body().path("items").get(0).path("unitCode").asString()).isEqualTo("DRL-1");
        assertThat(booking.body().path("customer").path("name").asString()).isEqualTo("Kofi Boateng");

        var board = owner.get("/api/board?days=14&from=" + day.minusDays(1)).body();
        var tag = board.path("tags").get(0);
        assertThat(tag.path("customer").asString()).isEqualTo("Kofi Boateng");
        assertThat(tag.path("readyAt").asString()).startsWith(day.plusDays(2) + "T17:30");
        assertThat(board.path("models").get(0).path("units").get(0).path("code").asString()).isEqualTo("DRL-1");

        var list = owner.get("/api/bookings?search=boat").body().path("bookings");
        assertThat(list.get(0).path("items").asString()).isEqualTo("Drill");
        assertThat(owner.get("/api/bookings?search=nobody").body().path("bookings").size()).isZero();
        assertThat(owner.get("/api/bookings?search=%231").body().path("bookings").size()).isEqualTo(1);
        assertThat(owner.get("/api/bookings?show=EARLIER").body().path("bookings").size()).isZero();
    }

    @Test
    void pressingBookTwiceMakesOneBooking() throws Exception {
        String id = newId();
        hold(id, at(9), at(17), any(drill));
        var answers = allAtOnce(10, i -> confirm(id));
        assertThat(answers).allSatisfy(answer -> {
            assertThat(answer.status()).isEqualTo(201);
            assertThat(answer.body().path("number").asInt()).isEqualTo(1);
        });
        assertThat(owner.get("/api/bookings").body().path("bookings").size()).isEqualTo(1);
        assertThat(owner.get("/api/customers?search=kofi").body().size()).isEqualTo(1);
    }

    @Test
    void sendingTheSameHoldTwiceKeepsOneItem() throws Exception {
        owner.addUnit(drill, "DRL-2");
        String id = newId();
        var statuses = allAtOnce(10, i -> hold(id, at(9), at(17), any(drill)).status());
        assertThat(statuses).containsOnly(200);
        assertThat(free(at(9), at(17))).isEqualTo(1);
    }

    @Test
    void anExpiredHoldFreesTheItemForSomeoneElse() {
        String slow = newId();
        hold(slow, at(9), at(17), any(drill));
        assertThat(free(at(9), at(17))).isZero();
        expireHolds();
        assertThat(free(at(9), at(17))).isEqualTo(1);
        assertThat(owner.get("/api/board?days=1&from=" + day).body().path("tags").size()).isZero();

        assertThat(book(at(9), at(17), any(drill)).status()).isEqualTo(201);
        var late = confirm(slow);
        assertThat(late.status()).isEqualTo(409);
        assertThat(late.text("detail")).contains("15 minutes");
    }

    @Test
    void anExpiredHoldCanStillBeBookedWhenNobodyElseWantedIt() {
        String id = newId();
        hold(id, at(9), at(17), any(drill));
        expireHolds();
        assertThat(confirm(id).status()).isEqualTo(201);
    }

    @Test
    void leavingTheFormFreesTheItemButNeverRemovesABooking() {
        String id = newId();
        hold(id, at(9), at(17), any(drill));
        assertThat(owner.send("DELETE", "/api/holds/" + id, null).status()).isEqualTo(204);
        assertThat(free(at(9), at(17))).isEqualTo(1);

        String booked = book(at(9), at(17), any(drill)).text("id");
        owner.send("DELETE", "/api/holds/" + booked, null);
        assertThat(owner.get("/api/bookings/" + booked).text("state")).isEqualTo("CONFIRMED");
        assertThat(hold(booked, at(9), at(17), any(drill)).status()).isEqualTo(409);
    }

    @Test
    void aBookingCanMoveToOtherTimesAndItemsButNotOntoAnother() {
        String second = owner.addUnit(drill, "DRL-2").text("id");
        String id = book(at(9), at(17), exact(drill, unit)).text("id");
        book(at(9), at(17), exact(drill, second));

        var clash = change(id, 1, at(9), at(17), exact(drill, second));
        assertThat(clash.status()).isEqualTo(409);
        assertThat(clash.field("items")).contains("not free then");
        assertThat(owner.get("/api/bookings/" + id).body().path("items").get(0).path("unitCode").asString())
                .isEqualTo("DRL-1");

        // Its own time does not count against it.
        var longer = change(id, 1, at(10), at(18), exact(drill, unit));
        assertThat(longer.status()).isEqualTo(200);
        assertThat(longer.text("endsAt")).startsWith(day + "T18:00");
        assertThat(change(id, 1, at(9), at(17), any(drill)).status()).isEqualTo(409);
    }

    @Test
    void aCancelledBookingFreesItsItemsAndStaysInTheRecord() {
        String id = book(at(9), at(17), any(drill)).text("id");
        assertThat(cancel(id, 1).text("state")).isEqualTo("CANCELLED");
        assertThat(free(at(9), at(17))).isEqualTo(1);
        assertThat(owner.get("/api/bookings").body().path("bookings").size()).isZero();
        assertThat(owner.get("/api/bookings?show=CANCELLED").body().path("bookings").get(0).path("items").asString())
                .isEqualTo("Drill");
        assertThat(cancel(id, 2).status()).isEqualTo(409);
        assertThat(change(id, 2, at(9), at(17), any(drill)).status()).isEqualTo(409);
    }

    @Test
    void anItemWithBookingsCannotBeRetired() {
        String id = book(at(9), at(17), any(drill)).text("id");
        var retired = Map.of("version", 0, "code", "DRL-1", "serialNumber", "", "serviceState", "RETIRED");
        var refused = owner.put("/api/units/" + unit, retired);
        assertThat(refused.status()).isEqualTo(409);
        assertThat(refused.field("serviceState")).isEqualTo("DRL-1 is still booked. Move or cancel its bookings first.");

        cancel(id, 1);
        assertThat(owner.put("/api/units/" + unit, retired).status()).isEqualTo(200);
        assertThat(hold(newId(), at(9), at(17), any(drill)).status()).isEqualTo(409);
    }

    @Test
    void wrongTimesAndCustomersAreExplained() {
        assertThat(hold(newId(), at(17), at(9), any(drill)).field("endsAt")).contains("after the collection");
        assertThat(hold(newId(), at(9).minusDays(11), at(17), any(drill)).field("startsAt")).contains("has passed");
        assertThat(hold(newId(), at(9), at(17).plusYears(2), any(drill)).field("endsAt")).contains("one year");
        assertThat(hold(newId(), at(9), at(17), List.of()).field("items")).contains("at least one");
        String id = newId();
        hold(id, at(9), at(17), any(drill));
        var noContact = owner.post("/api/bookings", Map.of("holdId", id, "note", "",
                "newCustomer", Map.of("name", "Kofi", "phone", " ", "email", "")));
        assertThat(noContact.field("phone")).contains("phone number or an email");
        assertThat(owner.post("/api/bookings", Map.of("holdId", id, "note", "")).status()).isEqualTo(400);
    }

    @Test
    void timesFollowTheShopsOwnClock() {
        ZoneId zone = ZoneId.of("America/New_York");
        var form = new HashMap<>(Browser.signUp("Shop " + UUID.randomUUID(), Browser.newEmail()));
        form.put("timeZone", zone.getId());
        owner = new Browser(port);
        assertThat(owner.post("/api/auth/sign-up", form).status()).isEqualTo(201);
        drill = owner.addModel("Drill");
        owner.addUnit(drill, "DRL-1");

        String id = book(at(9), at(17), any(drill)).text("id");
        UUID shop = shopOf(owner);
        OffsetDateTime saved = transaction.execute(status -> {
            choose(shop);
            return jdbc.sql("select starts_at from booking where id = ?").param(UUID.fromString(id))
                    .query(OffsetDateTime.class).single();
        });
        assertThat(saved.toInstant()).isEqualTo(at(9).atZone(zone).toInstant());

        // The hour that is skipped when clocks go forward.
        var change = zone.getRules().nextTransition(java.time.Instant.now());
        while (!change.isGap()) {
            change = zone.getRules().nextTransition(change.getInstant());
        }
        LocalDateTime missing = change.getDateTimeBefore().plusMinutes(30);
        assertThat(hold(newId(), missing, missing.plusDays(1), any(drill)).field("startsAt")).contains("clocks go forward");
    }

    @Test
    void workshopStaffSeeTheBoardWithoutCustomers() {
        String id = book(at(9), at(17), any(drill)).text("id");
        var workshop = owner.colleague(port, Browser.newEmail(), "WORKSHOP");
        var tag = workshop.get("/api/board?days=1&from=" + day).body().path("tags").get(0);
        assertThat(tag.path("bookingId").asString()).isEqualTo(id);
        assertThat(tag.path("customer").asString()).isEmpty();
        for (String address : List.of("/api/bookings", "/api/bookings/" + id, "/api/customers?search=kofi")) {
            assertThat(workshop.get(address).status()).as(address).isEqualTo(403);
        }
        assertThat(workshop.put("/api/holds/" + newId(), request(at(9), at(17), any(drill))).status()).isEqualTo(403);
        var counter = owner.colleague(port, Browser.newEmail(), "COUNTER");
        assertThat(counter.get("/api/bookings/" + id).status()).isEqualTo(200);
    }

    @Test
    void anotherShopCannotReachBookingsCustomersOrHolds() {
        var booking = book(at(9), at(17), any(drill));
        String id = booking.text("id");
        String customer = booking.body().path("customer").path("id").asString();
        String held = newId();
        hold(held, at(9).plusDays(3), at(17).plusDays(3), any(drill));

        var mine = owner;
        owner = Browser.owner(port);
        String ownDrill = owner.addModel("Drill");
        owner.addUnit(ownDrill, "DRL-1");
        assertThat(owner.get("/api/bookings/" + id).status()).isEqualTo(404);
        assertThat(cancel(id, 1).status()).isEqualTo(404);
        assertThat(change(id, 1, at(9), at(17), any(ownDrill)).status()).isEqualTo(404);
        assertThat(confirm(held).status()).isEqualTo(409);
        assertThat(hold(held, at(9), at(17), any(ownDrill)).status()).isEqualTo(409);
        assertThat(hold(newId(), at(9), at(17), any(drill)).status()).isEqualTo(404);
        assertThat(hold(newId(), at(9), at(17), exact(ownDrill, unit)).status()).isEqualTo(409);
        owner.send("DELETE", "/api/holds/" + held, null);
        assertThat(owner.get("/api/customers?search=kofi").body().size()).isZero();
        assertThat(owner.put("/api/customers/" + customer, Map.of("version", 0,
                "details", Map.of("name", "Mine", "phone", "1", "email", ""))).status()).isEqualTo(404);
        String own = newId();
        hold(own, at(9), at(17), any(ownDrill));
        assertThat(owner.post("/api/bookings", Map.of("holdId", own, "customerId", customer, "note", "")).status())
                .isEqualTo(404);
        assertThat(owner.get("/api/board?days=14&from=" + day).body().path("tags").size()).isEqualTo(1);

        owner = mine;
        assertThat(confirm(held).status()).isEqualTo(201);
    }

    @Test
    void longListsContinueWhereTheyStopped() {
        for (int i = 0; i < 52; i++) {
            assertThat(book(at(9).plusDays(i), at(17).plusDays(i), any(drill)).status()).isEqualTo(201);
        }
        var first = owner.get("/api/bookings").body();
        assertThat(first.path("bookings").size()).isEqualTo(50);
        assertThat(first.path("more").asBoolean()).isTrue();
        var rest = owner.get("/api/bookings?after=" + first.path("bookings").get(49).path("id").asString()).body();
        assertThat(rest.path("bookings").size()).isEqualTo(2);
        assertThat(rest.path("more").asBoolean()).isFalse();
    }

    private LocalDateTime at(int hour) {
        return day.atTime(hour, 0);
    }

    private static OffsetDateTime utc(LocalDateTime time) {
        return time.atZone(LONDON).toInstant().atOffset(ZoneOffset.UTC);
    }

    private static String newId() {
        return UUID.randomUUID().toString();
    }

    private static List<Map<String, String>> any(String model) {
        return List.of(Map.of("modelId", model));
    }

    private static List<Map<String, String>> exact(String model, String unit) {
        return List.of(Map.of("modelId", model, "unitId", unit));
    }

    private static Map<String, Object> request(LocalDateTime from, LocalDateTime to, List<Map<String, String>> items) {
        return Map.of("startsAt", from.toString(), "endsAt", to.toString(), "items", items);
    }

    private Browser.Answer hold(String id, LocalDateTime from, LocalDateTime to, List<Map<String, String>> items) {
        return owner.put("/api/holds/" + id, request(from, to, items));
    }

    private Browser.Answer confirm(String hold) {
        return owner.post("/api/bookings", Map.of("holdId", hold, "note", "",
                "newCustomer", Map.of("name", "Kofi Boateng", "phone", "020 7946 0000", "email", "")));
    }

    private Browser.Answer book(LocalDateTime from, LocalDateTime to, List<Map<String, String>> items) {
        String id = newId();
        var held = hold(id, from, to, items);
        return held.status() == 200 ? confirm(id) : held;
    }

    private Browser.Answer change(String id, long version, LocalDateTime from, LocalDateTime to,
            List<Map<String, String>> items) {
        var form = new HashMap<>(request(from, to, items));
        form.put("version", version);
        form.put("note", "");
        return owner.put("/api/bookings/" + id, form);
    }

    private Browser.Answer cancel(String id, long version) {
        return owner.post("/api/bookings/" + id + "/cancel", Map.of("version", version));
    }

    private int free(LocalDateTime from, LocalDateTime to) {
        return owner.get("/api/availability?from=" + from + "&to=" + to).body().get(0).path("free").size();
    }

    private void expireHolds() {
        UUID shop = shopOf(owner);
        transaction.executeWithoutResult(status -> {
            choose(shop);
            jdbc.sql("update booking set expires_at = now() - interval '1 second' where state = 'HELD'").update();
        });
    }

    private UUID shopOf(Browser browser) {
        String email = browser.get("/api/auth/me").text("email");
        return jdbc.sql("select shop_id from find_sign_in(?)").param(email).query(UUID.class).single();
    }

    private void choose(UUID shop) {
        jdbc.sql("select set_config('app.shop_id', ?, true)").param(shop.toString()).query(String.class).single();
    }

    private static <T> List<T> allAtOnce(int people, java.util.function.IntFunction<T> work) throws Exception {
        try (var pool = Executors.newVirtualThreadPerTaskExecutor()) {
            List<Callable<T>> calls = IntStream.range(0, people).<Callable<T>>mapToObj(i -> () -> work.apply(i)).toList();
            List<T> answers = new ArrayList<>();
            for (var answer : pool.invokeAll(calls)) {
                answers.add(answer.get());
            }
            return answers;
        }
    }
}
