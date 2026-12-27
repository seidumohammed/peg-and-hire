package com.pegandhire;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.TreeSet;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.transaction.support.TransactionTemplate;
import org.springframework.web.servlet.mvc.method.annotation.RequestMappingHandlerMapping;

/** One shop must never see or change another, even when our own code is wrong. */
@ServerTest
class SeparationTest {

    @Value("${local.server.port}")
    private int port;
    @Autowired
    private JdbcClient jdbc;
    @Autowired
    private TransactionTemplate transaction;
    @Autowired
    @Qualifier("requestMappingHandlerMapping")
    private RequestMappingHandlerMapping addresses;
    private Browser first;
    private Browser second;
    private String model;
    private String unit;

    @BeforeEach
    void twoShops() {
        jdbc.sql("delete from attempt").update();
        first = Browser.owner(port);
        second = Browser.owner(port);
        model = first.addModel("Drill");
        unit = first.addUnit(model, "A-1").text("id");
    }

    @Test
    void anotherShopGetsNotFoundForEveryRecord() {
        String person = first.get("/api/auth/me").text("id");
        var change = Map.of("version", 0, "name", "Mine", "description", "", "prepMinutes", 0, "depositMinor", 0);
        var unitChange = Map.of("version", 0, "code", "B-1", "serialNumber", "", "serviceState", "LOST");

        assertThat(second.get("/api/models/" + model).status()).isEqualTo(404);
        assertThat(second.put("/api/models/" + model, change).status()).isEqualTo(404);
        assertThat(second.addUnit(model, "B-1").status()).isEqualTo(404);
        assertThat(second.put("/api/units/" + unit, unitChange).status()).isEqualTo(404);
        assertThat(second.send("DELETE", "/api/staff/" + person, null).status()).isEqualTo(404);
        assertThat(second.get("/api/models").body().size()).isZero();
        assertThat(second.get("/api/staff").body().path("staff").size()).isEqualTo(1);
        assertThat(first.get("/api/models/" + model).text("name")).isEqualTo("Drill");
    }

    /** New addresses are checked too, because the list comes from the running application. */
    @Test
    void everyPrivateAddressRefusesAVisitor() {
        Set<String> checked = new TreeSet<>();
        addresses.getHandlerMethods().forEach((info, method) -> {
            for (String path : info.getPatternValues()) {
                if (!path.startsWith("/api/") || path.startsWith("/api/auth/")) {
                    continue;
                }
                for (var verb : info.getMethodsCondition().getMethods()) {
                    String real = path.replaceAll("\\{[^}]+}", UUID.randomUUID().toString());
                    assertThat(new Browser(port).send(verb.name(), real, null).status())
                            .as(verb + " " + path).isEqualTo(401);
                    checked.add(verb + " " + path);
                }
            }
        });
        assertThat(checked).hasSizeGreaterThanOrEqualTo(20);
    }

    @Test
    void everyTableWithAShopHasRowSecurity() {
        List<String> open = jdbc.sql("""
                select c.relname from pg_class c
                join pg_namespace n on n.oid = c.relnamespace and n.nspname = 'public'
                where c.relkind = 'r' and not c.relrowsecurity and (c.relname = 'shop' or exists (
                    select 1 from pg_attribute a where a.attrelid = c.oid and a.attname = 'shop_id'))""")
                .query(String.class).list();
        assertThat(open).isEmpty();
    }

    @Test
    void theDatabaseShowsNothingWithoutAShop() {
        assertThat(jdbc.sql("select count(*) from unit").query(Long.class).single()).isZero();
        assertThat(jdbc.sql("select count(*) from staff_member").query(Long.class).single()).isZero();
    }

    @Test
    void aQueryThatForgetsTheShopStillSeesOnlyItsOwnRows() {
        UUID other = shopOf(second);
        transaction.executeWithoutResult(status -> {
            choose(other);
            assertThat(jdbc.sql("select count(*) from unit").query(Long.class).single()).isZero();
            assertThat(jdbc.sql("update unit set serial_number = 'stolen'").update()).isZero();
        });
    }

    @Test
    void theDatabaseRefusesARowForAnotherShop() {
        UUID owner = shopOf(first);
        UUID other = shopOf(second);
        assertThatThrownBy(() -> transaction.executeWithoutResult(status -> {
            choose(other);
            insertUnit(owner);
        })).hasMessageContaining("row-level security");
        // Even with its own shop number, a unit cannot join another shop's model.
        assertThatThrownBy(() -> transaction.executeWithoutResult(status -> {
            choose(other);
            insertUnit(other);
        })).hasMessageContaining("foreign key");
    }

    @Test
    void theWebsiteCannotRewriteTheActivityRecord() {
        for (String sql : List.of("update activity set action = 'x'", "delete from activity",
                "alter table unit disable row level security")) {
            assertThatThrownBy(() -> jdbc.sql(sql).update()).as(sql).isInstanceOf(RuntimeException.class);
        }
        UUID owner = shopOf(first);
        transaction.executeWithoutResult(status -> {
            choose(owner);
            assertThat(jdbc.sql("select action from activity order by id").query(String.class).list())
                    .containsExactly("shop.created", "equipment.added", "unit.added");
        });
    }

    private UUID shopOf(Browser browser) {
        String email = browser.get("/api/auth/me").text("email");
        return jdbc.sql("select shop_id from find_sign_in(?)").param(email).query(UUID.class).single();
    }

    private void choose(UUID shop) {
        jdbc.sql("select set_config('app.shop_id', ?, true)").param(shop.toString()).query(String.class).single();
    }

    private void insertUnit(UUID shop) {
        jdbc.sql("""
                insert into unit (id, shop_id, model_id, code, service_state, version)
                values (?, ?, ?, 'Z-9', 'IN_SERVICE', 0)""")
                .params(UUID.randomUUID(), shop, UUID.fromString(model)).update();
    }
}
