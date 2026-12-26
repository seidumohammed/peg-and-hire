package com.pegandhire;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.Collections;
import java.util.HashSet;
import java.util.Map;
import java.util.Random;
import java.util.UUID;
import java.util.concurrent.Callable;
import java.util.concurrent.Executors;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.jdbc.core.simple.JdbcClient;

@ServerTest
class AccountsTest {

    @Value("${local.server.port}")
    private int port;
    @Autowired
    private JdbcClient jdbc;

    /** Every test calls from one address, so the limits by address are reset. */
    @BeforeEach
    void forgetEarlierTries() {
        jdbc.sql("delete from attempt").update();
    }

    @Test
    void signUpCreatesAShopAndSignsTheOwnerIn() {
        var browser = new Browser(port);
        String name = "Ákwaaba Tools " + UUID.randomUUID();
        var answer = browser.post("/api/auth/sign-up", Browser.signUp(name, Browser.newEmail()));

        assertThat(answer.status()).isEqualTo(201);
        assertThat(browser.get("/api/auth/me").body().path("shop").path("name").asString()).isEqualTo(name);
        assertThat(browser.get("/api/auth/me").body().path("shop").path("slug").asString())
                .startsWith("akwaaba-tools-");
        assertThat(browser.get("/api/auth/me").text("role")).isEqualTo("OWNER");
    }

    @Test
    void twoShopsWithOneNameGetDifferentAddresses() {
        String name = "Twin " + UUID.randomUUID();
        var first = new Browser(port).post("/api/auth/sign-up", Browser.signUp(name, Browser.newEmail()));
        var second = new Browser(port).post("/api/auth/sign-up", Browser.signUp(name, Browser.newEmail()));

        assertThat(second.status()).isEqualTo(201);
        assertThat(second.body().path("shop").path("slug")).isNotEqualTo(first.body().path("shop").path("slug"));
    }

    @Test
    void shopsWithOneNameCanSignUpAtTheSameMoment() throws Exception {
        String name = "Twin " + UUID.randomUUID();
        Callable<Browser.Answer> signUp = () -> new Browser(port)
                .post("/api/auth/sign-up", Browser.signUp(name, Browser.newEmail()));
        try (var pool = Executors.newVirtualThreadPerTaskExecutor()) {
            var addresses = new HashSet<String>();
            for (var answer : pool.invokeAll(Collections.nCopies(6, signUp))) {
                assertThat(answer.get().status()).isEqualTo(201);
                addresses.add(answer.get().body().path("shop").path("slug").asString());
            }
            assertThat(addresses).hasSize(6);
        }
    }

    @Test
    void signUpExplainsEachWrongField() {
        var answer = new Browser(port).post("/api/auth/sign-up", Map.of("shopName", " ", "timeZone", "UTC",
                "currency", "GBP", "name", "Ama", "email", "not-an-email", "password", "short"));

        assertThat(answer.status()).isEqualTo(400);
        assertThat(answer.field("shopName")).isEqualTo("Enter the shop's name.");
        assertThat(answer.field("email")).isEqualTo("Enter a full email address.");
        assertThat(answer.field("password")).isEqualTo("Use at least 10 characters.");
    }

    @Test
    void unknownTimeZoneCurrencyAndVeryLongPasswordAreRefused() {
        for (var wrong : Map.of("timeZone", "Mars/Base", "currency", "ZZZ", "password", "é".repeat(40)).entrySet()) {
            var form = new java.util.HashMap<>(Browser.signUp("Shop", Browser.newEmail()));
            form.put(wrong.getKey(), wrong.getValue());
            var answer = new Browser(port).post("/api/auth/sign-up", form);
            assertThat(answer.status()).as(wrong.getKey()).isEqualTo(400);
            assertThat(answer.field(wrong.getKey())).as(wrong.getKey()).isNotBlank();
        }
    }

    @Test
    void anEmailHasOneAccountWhateverItsCapitals() {
        String email = Browser.newEmail();
        new Browser(port).post("/api/auth/sign-up", Browser.signUp("One", email));
        var again = new Browser(port).post("/api/auth/sign-up", Browser.signUp("Two", email.toUpperCase()));

        assertThat(again.status()).isEqualTo(409);
        assertThat(again.field("email")).isEqualTo("This email already has an account.");
    }

    @Test
    void signInWorksAndSignOutEndsTheSessionOnTheServer() {
        String email = Browser.newEmail();
        new Browser(port).post("/api/auth/sign-up", Browser.signUp("Shop", email));
        var browser = new Browser(port);

        assertThat(signIn(browser, email, Browser.PASSWORD)).isEqualTo(200);
        String session = browser.cookie("peg_session");
        assertThat(browser.get("/api/models").status()).isEqualTo(200);
        assertThat(browser.post("/api/auth/sign-out", null).status()).isEqualTo(204);
        assertThat(browser.get("/api/models").status()).isEqualTo(401);
        String id = new String(java.util.Base64.getDecoder().decode(session));
        assertThat(jdbc.sql("select count(*) from spring_session where session_id = ?").param(id)
                .query(Long.class).single()).isZero();
    }

    @Test
    void wrongPasswordAndUnknownEmailGetTheSameAnswer() {
        String email = Browser.newEmail();
        new Browser(port).post("/api/auth/sign-up", Browser.signUp("Shop", email));
        var wrong = new Browser(port).post("/api/auth/sign-in", Map.of("email", email, "password", "wrong"));
        var unknown = new Browser(port).post("/api/auth/sign-in",
                Map.of("email", Browser.newEmail(), "password", "wrong"));

        assertThat(wrong.status()).isEqualTo(401);
        assertThat(unknown.status()).isEqualTo(401);
        assertThat(wrong.text("detail")).isEqualTo(unknown.text("detail"));
    }

    @Test
    void theEleventhTryInARowIsStoppedEvenWithTheRightPassword() {
        String email = Browser.newEmail();
        new Browser(port).post("/api/auth/sign-up", Browser.signUp("Shop", email));
        var browser = new Browser(port);
        for (int i = 0; i < 10; i++) {
            assertThat(signIn(browser, email, "wrong")).isEqualTo(401);
        }
        assertThat(signIn(browser, email, Browser.PASSWORD)).isEqualTo(429);
    }

    @Test
    void limitsCountEachVisitorAndIgnoreAFakedAddress() {
        var visitor = new Browser(port);
        visitor.headers.put("CF-Connecting-IP", "203.0.113." + (1 + new Random().nextInt(250)));
        for (int i = 0; i < 60; i++) {
            visitor.headers.put("X-Forwarded-For", "198.51.100." + i);
            assertThat(openInvitation(visitor)).isEqualTo(404);
        }
        assertThat(openInvitation(visitor)).isEqualTo(429);

        visitor.headers.put("CF-Connecting-IP", "192.0.2." + (1 + new Random().nextInt(250)));
        assertThat(openInvitation(visitor)).isEqualTo(404);
    }

    private static int openInvitation(Browser browser) {
        return browser.post("/api/auth/invitation", Map.of("token", "unknown")).status();
    }

    @Test
    void aChangeWithoutTheCsrfTokenIsRefused() {
        var browser = Browser.owner(port);
        browser.sendCsrf = false;
        assertThat(browser.post("/api/models", Map.of("name", "Drill")).status()).isEqualTo(403);
    }

    @Test
    void theSessionCookieIsHiddenFromScriptsAndChangesAtSignIn() {
        String email = Browser.newEmail();
        var browser = new Browser(port);
        browser.post("/api/auth/sign-up", Browser.signUp("Shop", email));
        String before = browser.cookie("peg_session");
        var answer = browser.post("/api/auth/sign-in", Map.of("email", email, "password", Browser.PASSWORD));

        assertThat(browser.cookie("peg_session")).isNotEqualTo(before);
        assertThat(answer.raw().headers().allValues("Set-Cookie"))
                .anySatisfy(cookie -> assertThat(cookie).startsWith("peg_session=")
                        .contains("HttpOnly").containsIgnoringCase("SameSite=Lax"));
    }

    @Test
    void anInvitedPersonJoinsOnceWithTheChosenRole() {
        var owner = Browser.owner(port);
        String email = Browser.newEmail();
        String token = invite(owner, email, "COUNTER");
        var person = new Browser(port);

        assertThat(person.post("/api/auth/invitation", Map.of("token", token)).text("email")).isEqualTo(email);
        var accept = Map.of("token", token, "password", Browser.PASSWORD);
        assertThat(person.post("/api/auth/invitation/accept", accept).text("role")).isEqualTo("COUNTER");
        assertThat(new Browser(port).post("/api/auth/invitation/accept", accept).status()).isEqualTo(404);
        assertThat(owner.get("/api/staff").body().path("staff").size()).isEqualTo(2);
        assertThat(owner.get("/api/staff").body().path("invitations").size()).isZero();
    }

    @Test
    void aNewLinkReplacesTheOldOneAndOwnersCannotBeInvited() {
        var owner = Browser.owner(port);
        String email = Browser.newEmail();
        String old = invite(owner, email, "WORKSHOP");
        invite(owner, email, "WORKSHOP");

        assertThat(new Browser(port).post("/api/auth/invitation", Map.of("token", old)).status()).isEqualTo(404);
        assertThat(owner.post("/api/staff/invitations",
                Map.of("name", "X", "email", email, "role", "OWNER")).status()).isEqualTo(400);
    }

    @Test
    void onlyTheOwnerManagesStaffAndEquipment() {
        var owner = Browser.owner(port);
        String model = owner.addModel("Drill");
        for (String role : new String[] {"COUNTER", "WORKSHOP"}) {
            var person = owner.colleague(port, Browser.newEmail(), role);
            assertThat(person.get("/api/models").status()).isEqualTo(200);
            assertThat(person.get("/api/staff").status()).isEqualTo(403);
            assertThat(person.addUnit(model, "A-1").status()).isEqualTo(403);
            assertThat(person.post("/api/models", Map.of("name", "Saw", "description", "", "prepMinutes", 0,
                    "depositMinor", 0)).status()).isEqualTo(403);
        }
    }

    @Test
    void aRemovedPersonIsSignedOutAtOnceAndCannotReturn() {
        var owner = Browser.owner(port);
        String email = Browser.newEmail();
        var person = owner.colleague(port, email, "COUNTER");
        String id = person.get("/api/auth/me").text("id");

        assertThat(owner.send("DELETE", "/api/staff/" + id, null).status()).isEqualTo(204);
        assertThat(person.get("/api/models").status()).isEqualTo(401);
        assertThat(signIn(new Browser(port), email, Browser.PASSWORD)).isEqualTo(401);
    }

    @Test
    void theOwnerCannotRemoveThemselves() {
        var owner = Browser.owner(port);
        String id = owner.get("/api/auth/me").text("id");
        assertThat(owner.send("DELETE", "/api/staff/" + id, null).status()).isEqualTo(409);
    }

    private static int signIn(Browser browser, String email, String password) {
        return browser.post("/api/auth/sign-in", Map.of("email", email, "password", password)).status();
    }

    private static String invite(Browser owner, String email, String role) {
        return owner.post("/api/staff/invitations", Map.of("name", "Kofi", "email", email, "role", role))
                .text("token");
    }
}
