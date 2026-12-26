package com.pegandhire.accounts;

import com.pegandhire.shared.CurrentStaff;
import com.pegandhire.shared.Refused;
import com.pegandhire.shared.Role;
import com.pegandhire.shared.ShopContext;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.Locale;
import java.util.UUID;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.web.context.SecurityContextRepository;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

/** Everything that works before a person is signed in. */
@RestController
@RequestMapping("/api/auth")
class AuthController {

    record SignUpRequest(
            @NotBlank(message = "Enter the shop's name.")
            @Size(max = 80, message = "Use 80 characters or fewer.") String shopName,
            @NotBlank(message = "Choose a time zone.") @Size(max = 60) String timeZone,
            @NotBlank(message = "Choose a currency.") @Size(max = 3) String currency,
            @NotBlank(message = "Enter your name.")
            @Size(max = 80, message = "Use 80 characters or fewer.") String name,
            @NotBlank(message = "Enter your email.") @Email(message = "Enter a full email address.")
            @Size(max = 200, message = "Use a shorter email address.") String email,
            @NotBlank(message = "Choose a password.")
            @Size(min = 10, message = "Use at least 10 characters.") String password) {
    }

    record SignInRequest(@NotBlank(message = "Enter your email.") @Size(max = 200) String email,
            @NotBlank(message = "Enter your password.") @Size(max = 200) String password) {
    }

    record InvitationRequest(@NotBlank @Size(max = 100) String token) {
    }

    record AcceptRequest(@NotBlank @Size(max = 100) String token,
            @NotBlank(message = "Choose a password.")
            @Size(min = 10, message = "Use at least 10 characters.") String password) {
    }

    record InvitationSummary(String shopName, String name, String email, Role role) {
    }

    record Me(UUID id, String name, String email, Role role, Accounts.ShopView shop) {
    }

    private final Accounts accounts;
    private final AttemptLimiter limiter;
    private final int signUpsPerHour;
    private final SecurityContextRepository contexts;

    AuthController(Accounts accounts, AttemptLimiter limiter, SecurityContextRepository contexts,
            @Value("${peg.sign-ups-per-hour}") int signUpsPerHour) {
        this.accounts = accounts;
        this.limiter = limiter;
        this.signUpsPerHour = signUpsPerHour;
        this.contexts = contexts;
    }

    @GetMapping("/me")
    Me me(@AuthenticationPrincipal CurrentStaff staff) {
        if (staff == null) {
            throw new Refused(HttpStatus.UNAUTHORIZED, null, "Please sign in.");
        }
        return describe(staff);
    }

    @PostMapping("/sign-up")
    @ResponseStatus(HttpStatus.CREATED)
    Me signUp(@Valid @RequestBody SignUpRequest form, HttpServletRequest request, HttpServletResponse response) {
        limiter.count("sign-up-address", request.getRemoteAddr(), signUpsPerHour, 60);
        checkPasswordLength(form.password());
        CurrentStaff owner = accounts.signUp(form.shopName().strip(), form.timeZone(), form.currency(),
                form.name().strip(), cleanEmail(form.email()), form.password());
        return startSession(owner, request, response);
    }

    @PostMapping("/sign-in")
    Me signIn(@Valid @RequestBody SignInRequest form, HttpServletRequest request, HttpServletResponse response) {
        String email = cleanEmail(form.email());
        limiter.count("sign-in-address", request.getRemoteAddr(), 100, 15);
        limiter.count("sign-in-email", email, 10, 15);
        CurrentStaff staff = accounts.signIn(email, form.password())
                .orElseThrow(() -> new Refused(HttpStatus.UNAUTHORIZED, null, "The email or password is wrong."));
        limiter.clear("sign-in-email", email);
        return startSession(staff, request, response);
    }

    @PostMapping("/sign-out")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void signOut(HttpServletRequest request) {
        var session = request.getSession(false);
        if (session != null) {
            session.invalidate();
        }
        SecurityContextHolder.clearContext();
    }

    @PostMapping("/invitation")
    InvitationSummary invitation(@Valid @RequestBody InvitationRequest form, HttpServletRequest request) {
        limiter.count("invitation-address", request.getRemoteAddr(), 60, 15);
        var found = accounts.invitation(form.token());
        return new InvitationSummary(found.shopName(), found.name(), found.email(), found.role());
    }

    @PostMapping("/invitation/accept")
    @ResponseStatus(HttpStatus.CREATED)
    Me accept(@Valid @RequestBody AcceptRequest form, HttpServletRequest request, HttpServletResponse response) {
        limiter.count("invitation-address", request.getRemoteAddr(), 60, 15);
        checkPasswordLength(form.password());
        return startSession(accounts.acceptInvitation(form.token(), form.password()), request, response);
    }

    static String cleanEmail(String email) {
        return email.strip().toLowerCase(Locale.ROOT);
    }

    /** BCrypt reads only 72 bytes. Refusing is better than ignoring the rest. */
    private static void checkPasswordLength(String password) {
        if (password.getBytes(StandardCharsets.UTF_8).length > 72) {
            throw new Refused(HttpStatus.BAD_REQUEST, "password", "Use a shorter password, up to 72 characters.");
        }
    }

    private Me startSession(CurrentStaff staff, HttpServletRequest request, HttpServletResponse response) {
        // A new session, so an address planted before signing in is worthless.
        var old = request.getSession(false);
        if (old != null) {
            old.invalidate();
        }
        request.getSession(true);
        var context = SecurityContextHolder.createEmptyContext();
        context.setAuthentication(UsernamePasswordAuthenticationToken.authenticated(staff, null,
                List.of(new SimpleGrantedAuthority("ROLE_" + staff.role()))));
        SecurityContextHolder.setContext(context);
        contexts.saveContext(context, request, response);
        return describe(staff);
    }

    private Me describe(CurrentStaff staff) {
        return new Me(staff.staffId(), staff.displayName(), staff.email(), staff.role(),
                ShopContext.callAs(staff.shopId(), () -> accounts.shop(staff)));
    }
}
