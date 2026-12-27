package com.pegandhire.shared;

import org.springframework.stereotype.Controller;
import org.springframework.web.bind.annotation.GetMapping;

/** Sends the website's own addresses to the React app, so reloading a page works. */
@Controller
class WebsitePages {

    @GetMapping({"/", "/sign-in", "/sign-up", "/join", "/equipment", "/equipment/{id}", "/staff",
            "/board", "/bookings", "/bookings/new", "/bookings/{id}", "/bookings/{id}/edit"})
    String app() {
        return "forward:/index.html";
    }
}
