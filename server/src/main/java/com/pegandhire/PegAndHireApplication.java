package com.pegandhire;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.boot.security.autoconfigure.UserDetailsServiceAutoConfiguration;

/** Staff come from our own tables, so Spring's sample user is switched off. */
@SpringBootApplication(exclude = UserDetailsServiceAutoConfiguration.class)
public class PegAndHireApplication {

    public static void main(String[] args) {
        SpringApplication.run(PegAndHireApplication.class, args);
    }
}
