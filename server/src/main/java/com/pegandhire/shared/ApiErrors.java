package com.pegandhire.shared;

import java.util.LinkedHashMap;
import java.util.Map;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.dao.OptimisticLockingFailureException;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.HttpStatusCode;
import org.springframework.http.ProblemDetail;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.context.request.WebRequest;
import org.springframework.web.servlet.mvc.method.annotation.ResponseEntityExceptionHandler;

/** One shape for every error: RFC 9457, plus a message for each wrong field. */
@RestControllerAdvice
class ApiErrors extends ResponseEntityExceptionHandler {

    /** Database rules that a person can break by typing, and what to tell them. */
    private static final Map<String, String[]> RULES = Map.of(
            "staff_email_unique", new String[] {"email", "This email already has an account."},
            "model_name_unique", new String[] {"name", "You already have equipment with this name."},
            "unit_code_unique", new String[] {"code", "Another item already uses this code."},
            "unit_calendar_no_overlap", new String[] {"items", "Someone just booked one of these items. Choose again."},
            "booking_pkey", new String[] {null, "This booking could not be started. Please begin again."});

    @ExceptionHandler
    ProblemDetail refused(Refused refused) {
        return problem(refused.status(), refused.field(), refused.getMessage());
    }

    @ExceptionHandler
    ProblemDetail changedMeanwhile(OptimisticLockingFailureException ignored) {
        return problem(HttpStatus.CONFLICT, null,
                "Someone else changed this while you were editing. Reload to see the latest version.");
    }

    @ExceptionHandler
    ProblemDetail databaseRule(DataIntegrityViolationException problem) {
        // Hibernate and plain SQL wrap the error differently, but both quote the rule's name.
        String message = String.valueOf(problem.getMostSpecificCause().getMessage());
        for (var rule : RULES.entrySet()) {
            if (message.contains('"' + rule.getKey() + '"')) {
                return problem(HttpStatus.CONFLICT, rule.getValue()[0], rule.getValue()[1]);
            }
        }
        throw problem;
    }

    @Override
    protected ResponseEntity<Object> handleMethodArgumentNotValid(MethodArgumentNotValidException wrong,
            HttpHeaders headers, HttpStatusCode status, WebRequest request) {
        Map<String, String> fields = new LinkedHashMap<>();
        wrong.getBindingResult().getFieldErrors()
                .forEach(error -> fields.putIfAbsent(error.getField(), error.getDefaultMessage()));
        ProblemDetail body = ProblemDetail.forStatusAndDetail(status, "Please check the marked fields.");
        body.setProperty("fields", fields);
        return ResponseEntity.status(status).headers(headers).body(body);
    }

    private static ProblemDetail problem(HttpStatus status, String field, String message) {
        ProblemDetail body = ProblemDetail.forStatusAndDetail(status, message);
        if (field != null) {
            body.setProperty("fields", Map.of(field, message));
        }
        return body;
    }
}
