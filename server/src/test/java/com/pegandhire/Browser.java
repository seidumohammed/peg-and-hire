package com.pegandhire;

import java.io.IOException;
import java.net.CookieManager;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.util.HashMap;
import java.util.Map;
import java.util.UUID;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/** A small stand-in for a browser: real requests, its own cookies, the CSRF header. */
class Browser {

    static final String PASSWORD = "correct horse battery";
    private static final JsonMapper JSON = JsonMapper.builder().build();

    record Answer(int status, JsonNode body, HttpResponse<String> raw) {

        String text(String field) {
            return body.path(field).asString();
        }

        String field(String name) {
            return body.path("fields").path(name).asString();
        }
    }

    private final CookieManager cookies = new CookieManager();
    private final HttpClient http = HttpClient.newBuilder().cookieHandler(cookies).build();
    private final String base;
    boolean sendCsrf = true;
    /** Extra headers, such as those a hosting company adds. */
    final Map<String, String> headers = new HashMap<>();

    Browser(int port) {
        this.base = "http://127.0.0.1:" + port;
    }

    /** A new shop with its owner signed in. */
    static Browser owner(int port) {
        var browser = new Browser(port);
        var answer = browser.post("/api/auth/sign-up", signUp("Shop " + UUID.randomUUID(), newEmail()));
        if (answer.status() != 201) {
            throw new AssertionError("Sign-up failed: " + answer);
        }
        return browser;
    }

    static String newEmail() {
        return "p" + UUID.randomUUID().toString().replace("-", "") + "@example.com";
    }

    static Map<String, Object> signUp(String shop, String email) {
        return Map.of("shopName", shop, "timeZone", "Europe/London", "currency", "GBP", "name", "Ama Mensah",
                "email", email, "password", PASSWORD);
    }

    /** Invites a person and returns them signed in. */
    Browser colleague(int port, String email, String role) {
        String token = post("/api/staff/invitations", Map.of("name", "Kofi", "email", email, "role", role))
                .text("token");
        var browser = new Browser(port);
        browser.post("/api/auth/invitation/accept", Map.of("token", token, "password", PASSWORD));
        return browser;
    }

    String addModel(String name) {
        return post("/api/models", Map.of("name", name, "description", "", "prepMinutes", 30,
                "depositMinor", 5000)).text("id");
    }

    Answer addUnit(String modelId, String code) {
        return post("/api/models/" + modelId + "/units", Map.of("code", code, "serialNumber", ""));
    }

    Answer get(String path) {
        return send("GET", path, null);
    }

    Answer post(String path, Object body) {
        return send("POST", path, body);
    }

    Answer put(String path, Object body) {
        return send("PUT", path, body);
    }

    Answer send(String method, String path, Object body) {
        try {
            if (sendCsrf && !method.equals("GET")) {
                call("GET", "/api/auth/me", null);
            }
            return call(method, path, body);
        } catch (IOException problem) {
            throw new AssertionError(problem);
        } catch (InterruptedException stopped) {
            Thread.currentThread().interrupt();
            throw new AssertionError(stopped);
        }
    }

    String cookie(String name) {
        return cookies.getCookieStore().getCookies().stream().filter(c -> c.getName().equals(name))
                .map(java.net.HttpCookie::getValue).findFirst().orElse(null);
    }

    private Answer call(String method, String path, Object body) throws IOException, InterruptedException {
        var request = HttpRequest.newBuilder(URI.create(base + path))
                .method(method, body == null ? HttpRequest.BodyPublishers.noBody()
                        : HttpRequest.BodyPublishers.ofString(JSON.writeValueAsString(body)))
                .header("Content-Type", "application/json");
        headers.forEach(request::header);
        String token = cookie("XSRF-TOKEN");
        if (sendCsrf && token != null) {
            request.header("X-XSRF-TOKEN", token);
        }
        var response = http.send(request.build(), HttpResponse.BodyHandlers.ofString());
        String text = response.body();
        boolean json = text.startsWith("{") || text.startsWith("[");
        return new Answer(response.statusCode(), json ? JSON.readTree(text) : JSON.createObjectNode(), response);
    }
}
