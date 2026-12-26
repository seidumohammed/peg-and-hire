package com.pegandhire.shared;

import org.springframework.http.HttpStatus;

/** A request we understood and will not carry out, with a sentence for the user. */
public class Refused extends RuntimeException {

    private static final long serialVersionUID = 1L;

    private final HttpStatus status;
    private final String field;

    public Refused(HttpStatus status, String field, String message) {
        super(message);
        this.status = status;
        this.field = field;
    }

    public static Refused notFound() {
        return new Refused(HttpStatus.NOT_FOUND, null, "We could not find that.");
    }

    HttpStatus status() {
        return status;
    }

    String field() {
        return field;
    }
}
