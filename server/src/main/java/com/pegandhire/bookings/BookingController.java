package com.pegandhire.bookings;

import com.pegandhire.shared.CurrentStaff;
import com.pegandhire.shared.Refused;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Locale;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

/** Everyone sees the board. Only the owner and counter staff see customers and make bookings. */
@RestController
@RequestMapping("/api")
class BookingController {

    private static final String COUNTER = "hasAnyRole('OWNER', 'COUNTER')";

    record WantedItem(@NotNull UUID modelId, UUID unitId) {
    }

    record HoldRequest(
            @NotNull(message = "Choose when it is collected.") LocalDateTime startsAt,
            @NotNull(message = "Choose when it comes back.") LocalDateTime endsAt,
            @NotEmpty(message = "Add at least one item.")
            @Size(max = 50, message = "Use up to 50 items in one booking.") List<@Valid @NotNull WantedItem> items) {
    }

    record CustomerDetails(
            @NotBlank(message = "Enter the customer's name.")
            @Size(max = 100, message = "Use 100 characters or fewer.") String name,
            @NotNull @Size(max = 30, message = "Use 30 characters or fewer.") String phone,
            @NotNull @Email(message = "Enter a full email address.")
            @Size(max = 200, message = "Use a shorter email address.") String email) {

        Customers.Details checked() {
            if (phone.isBlank() && email.isBlank()) {
                throw new Refused(HttpStatus.BAD_REQUEST, "phone", "Enter a phone number or an email.");
            }
            return new Customers.Details(name.strip(), phone.strip(), email.strip().toLowerCase(Locale.ROOT));
        }
    }

    record CustomerChange(@NotNull Long version, @Valid @NotNull CustomerDetails details) {
    }

    /** Either a customer we know or the details of a new one. */
    record BookingRequest(@NotNull UUID holdId, UUID customerId, @Valid CustomerDetails newCustomer,
            @NotNull @Size(max = 1000, message = "Use 1,000 characters or fewer.") String note) {
    }

    record BookingChange(@NotNull Long version,
            @NotNull(message = "Choose when it is collected.") LocalDateTime startsAt,
            @NotNull(message = "Choose when it comes back.") LocalDateTime endsAt,
            @NotEmpty(message = "Add at least one item.")
            @Size(max = 50, message = "Use up to 50 items in one booking.") List<@Valid @NotNull WantedItem> items,
            @NotNull @Size(max = 1000, message = "Use 1,000 characters or fewer.") String note) {
    }

    record Cancellation(@NotNull Long version) {
    }

    private final Bookings bookings;
    private final Board board;
    private final Customers customers;

    BookingController(Bookings bookings, Board board, Customers customers) {
        this.bookings = bookings;
        this.board = board;
        this.customers = customers;
    }

    @GetMapping("/board")
    Board.BoardView board(@AuthenticationPrincipal CurrentStaff staff,
            @RequestParam(required = false) LocalDate from,
            @RequestParam(defaultValue = "14") @Min(1) @Max(31) int days) {
        return board.board(staff, from, days);
    }

    @GetMapping("/availability")
    List<Board.FreeModel> free(@AuthenticationPrincipal CurrentStaff staff, @RequestParam LocalDateTime from,
            @RequestParam LocalDateTime to, @RequestParam(required = false) UUID booking) {
        if (!from.isBefore(to)) {
            throw new Refused(HttpStatus.BAD_REQUEST, "endsAt", "The return must be after the collection.");
        }
        return board.free(staff, from, to, booking);
    }

    @PutMapping("/holds/{id}")
    @PreAuthorize(COUNTER)
    Bookings.HoldView hold(@AuthenticationPrincipal CurrentStaff staff, @PathVariable UUID id,
            @Valid @RequestBody HoldRequest form) {
        return bookings.hold(staff, id, form.startsAt(), form.endsAt(), wanted(form.items()));
    }

    @DeleteMapping("/holds/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @PreAuthorize(COUNTER)
    void release(@AuthenticationPrincipal CurrentStaff staff, @PathVariable UUID id) {
        bookings.release(staff, id);
    }

    @PostMapping("/bookings")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize(COUNTER)
    Bookings.BookingView book(@AuthenticationPrincipal CurrentStaff staff,
            @Valid @RequestBody BookingRequest form) {
        if ((form.customerId() == null) == (form.newCustomer() == null)) {
            throw new Refused(HttpStatus.BAD_REQUEST, null, "Choose a customer or enter a new one.");
        }
        return bookings.confirm(staff, form.holdId(), form.customerId(),
                form.newCustomer() == null ? null : form.newCustomer().checked(), form.note().strip());
    }

    @GetMapping("/bookings")
    @PreAuthorize(COUNTER)
    Board.BookingPage list(@AuthenticationPrincipal CurrentStaff staff,
            @RequestParam(defaultValue = "COMING") Board.Show show,
            @RequestParam(defaultValue = "") @Size(max = 100) String search,
            @RequestParam(required = false) UUID after) {
        return board.list(staff, show, search.strip(), after);
    }

    @GetMapping("/bookings/{id}")
    @PreAuthorize(COUNTER)
    Bookings.BookingView get(@AuthenticationPrincipal CurrentStaff staff, @PathVariable UUID id) {
        return bookings.find(staff, id);
    }

    @PutMapping("/bookings/{id}")
    @PreAuthorize(COUNTER)
    Bookings.BookingView change(@AuthenticationPrincipal CurrentStaff staff, @PathVariable UUID id,
            @Valid @RequestBody BookingChange form) {
        return bookings.change(staff, id, form.version(), form.startsAt(), form.endsAt(), wanted(form.items()),
                form.note().strip());
    }

    @PostMapping("/bookings/{id}/cancel")
    @PreAuthorize(COUNTER)
    Bookings.BookingView cancel(@AuthenticationPrincipal CurrentStaff staff, @PathVariable UUID id,
            @Valid @RequestBody Cancellation form) {
        return bookings.cancel(staff, id, form.version());
    }

    @GetMapping("/customers")
    @PreAuthorize(COUNTER)
    List<Customers.CustomerView> customers(@AuthenticationPrincipal CurrentStaff staff,
            @RequestParam @Size(min = 2, max = 100) String search) {
        return customers.search(staff, search.strip());
    }

    @PutMapping("/customers/{id}")
    @PreAuthorize(COUNTER)
    Customers.CustomerView changeCustomer(@AuthenticationPrincipal CurrentStaff staff, @PathVariable UUID id,
            @Valid @RequestBody CustomerChange form) {
        return customers.change(staff, id, form.version(), form.details().checked());
    }

    private static List<Bookings.Wanted> wanted(List<WantedItem> items) {
        return items.stream().map(item -> new Bookings.Wanted(item.modelId(), item.unitId())).toList();
    }
}
