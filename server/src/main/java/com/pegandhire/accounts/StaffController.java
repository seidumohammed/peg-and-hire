package com.pegandhire.accounts;

import com.pegandhire.shared.CurrentStaff;
import com.pegandhire.shared.Role;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.util.List;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/staff")
@PreAuthorize("hasRole('OWNER')")
class StaffController {

    record InviteRequest(
            @NotBlank(message = "Enter their name.")
            @Size(max = 80, message = "Use 80 characters or fewer.") String name,
            @NotBlank(message = "Enter their email.") @Email(message = "Enter a full email address.")
            @Size(max = 200, message = "Use a shorter email address.") String email,
            @NotNull(message = "Choose a role.") Role role) {
    }

    record InviteLink(String token) {
    }

    record StaffList(List<Accounts.StaffView> staff, List<Accounts.InvitationView> invitations) {
    }

    private final Accounts accounts;

    StaffController(Accounts accounts) {
        this.accounts = accounts;
    }

    @GetMapping
    StaffList list(@AuthenticationPrincipal CurrentStaff owner) {
        return new StaffList(accounts.staff(owner), accounts.openInvitations(owner));
    }

    @PostMapping("/invitations")
    @ResponseStatus(HttpStatus.CREATED)
    InviteLink invite(@AuthenticationPrincipal CurrentStaff owner, @Valid @RequestBody InviteRequest form) {
        return new InviteLink(accounts.invite(owner, form.name().strip(),
                AuthController.cleanEmail(form.email()), form.role()));
    }

    @DeleteMapping("/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void remove(@AuthenticationPrincipal CurrentStaff owner, @PathVariable UUID id) {
        accounts.remove(owner, id);
    }
}
