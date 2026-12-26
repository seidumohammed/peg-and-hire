package com.pegandhire;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.List;
import java.util.Map;
import java.util.concurrent.Callable;
import java.util.concurrent.Executors;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.jdbc.core.simple.JdbcClient;

@ServerTest
class CatalogueTest {

    @Value("${local.server.port}")
    private int port;
    @Autowired
    private JdbcClient jdbc;
    private Browser owner;

    @BeforeEach
    void newShop() {
        jdbc.sql("delete from attempt").update();
        owner = Browser.owner(port);
    }

    @Test
    void equipmentAndUnitsAreSavedAndCounted() {
        String id = owner.addModel("18V hammer drill");
        assertThat(owner.addUnit(id, " drl-014 ").text("code")).isEqualTo("DRL-014");
        var second = owner.addUnit(id, "DRL-015");
        owner.put("/api/units/" + second.text("id"), Map.of("version", 0, "code", "DRL-015",
                "serialNumber", "SN9", "serviceState", "RETIRED"));

        var list = owner.get("/api/models").body();
        assertThat(list.get(0).path("unitsInService").asInt()).isEqualTo(1);
        assertThat(list.get(0).path("unitsTotal").asInt()).isEqualTo(2);
        var model = owner.get("/api/models/" + id).body();
        assertThat(model.path("depositMinor").asLong()).isEqualTo(5000);
        assertThat(model.path("units").get(1).path("serialNumber").asString()).isEqualTo("SN9");
    }

    @Test
    void codesAndNamesAreUniqueInsideOneShopOnly() {
        String id = owner.addModel("Drill");
        owner.addUnit(id, "A-1");
        var sameCode = owner.addUnit(id, "a-1");
        var sameName = owner.post("/api/models", Map.of("name", "DRILL", "description", "", "prepMinutes", 0,
                "depositMinor", 0));

        assertThat(sameCode.status()).isEqualTo(409);
        assertThat(sameCode.field("code")).isEqualTo("Another unit already uses this code.");
        assertThat(sameName.status()).isEqualTo(409);
        assertThat(sameName.field("name")).isNotBlank();

        var other = Browser.owner(port);
        assertThat(other.addUnit(other.addModel("Drill"), "A-1").status()).isEqualTo(201);
    }

    @Test
    void wrongValuesAreExplained() {
        String id = owner.addModel("Drill");
        assertThat(owner.addUnit(id, "bad code!").field("code")).contains("DRL-014");
        var answer = owner.post("/api/models", Map.of("name", "", "description", "", "prepMinutes", -1,
                "depositMinor", -5));
        assertThat(answer.status()).isEqualTo(400);
        assertThat(answer.field("name")).isNotBlank();
        assertThat(answer.field("prepMinutes")).isNotBlank();
        assertThat(answer.field("depositMinor")).isNotBlank();
    }

    @Test
    void anOldVersionIsRefused() {
        String id = owner.addModel("Drill");
        assertThat(rename(id, 0, "Drill one").status()).isEqualTo(200);
        var late = rename(id, 0, "Drill two");
        assertThat(late.status()).isEqualTo(409);
        assertThat(late.text("detail")).startsWith("Someone else changed this");
        assertThat(owner.get("/api/models/" + id).text("name")).isEqualTo("Drill one");
    }

    @Test
    void whenManySaveTheSameVersionAtOnceExactlyOneWins() throws Exception {
        String id = owner.addModel("Drill");
        try (var pool = Executors.newVirtualThreadPerTaskExecutor()) {
            List<Callable<Integer>> work = java.util.stream.IntStream.range(0, 20)
                    .<Callable<Integer>>mapToObj(i -> () -> rename(id, 0, "Drill " + i).status()).toList();
            var statuses = pool.invokeAll(work).stream().map(result -> {
                try {
                    return result.get();
                } catch (Exception problem) {
                    throw new AssertionError(problem);
                }
            }).toList();
            assertThat(statuses).filteredOn(status -> status == 200).hasSize(1);
            assertThat(statuses).filteredOn(status -> status == 409).hasSize(19);
        }
    }

    private Browser.Answer rename(String id, long version, String name) {
        return owner.put("/api/models/" + id, Map.of("version", version, "name", name, "description", "",
                "prepMinutes", 0, "depositMinor", 0));
    }
}
