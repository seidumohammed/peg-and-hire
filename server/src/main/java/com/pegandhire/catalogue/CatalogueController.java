package com.pegandhire.catalogue;

import com.pegandhire.shared.CurrentStaff;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.util.List;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

/** All staff can look. Only the owner can change equipment. */
@RestController
@RequestMapping("/api")
class CatalogueController {

    private static final String CODE = "\\s*[A-Za-z0-9][A-Za-z0-9-]{0,19}\\s*";
    private static final String CODE_HELP = "Use up to 20 letters, numbers and dashes, such as DRL-014.";

    record NewModel(
            @NotBlank(message = "Enter a name.")
            @Size(max = 100, message = "Use 100 characters or fewer.") String name,
            @NotNull @Size(max = 1000, message = "Use 1,000 characters or fewer.") String description,
            @NotNull(message = "Enter the preparation time.")
            @Min(value = 0, message = "This cannot be negative.")
            @Max(value = 10080, message = "Use 7 days or less.") Integer prepMinutes,
            @NotNull(message = "Enter the deposit, or 0.")
            @Min(value = 0, message = "This cannot be negative.")
            @Max(value = 100_000_000_000L, message = "This amount is too large.") Long depositMinor) {
    }

    record ModelChange(@NotNull Long version,
            @NotBlank(message = "Enter a name.")
            @Size(max = 100, message = "Use 100 characters or fewer.") String name,
            @NotNull @Size(max = 1000, message = "Use 1,000 characters or fewer.") String description,
            @NotNull(message = "Enter the preparation time.")
            @Min(value = 0, message = "This cannot be negative.")
            @Max(value = 10080, message = "Use 7 days or less.") Integer prepMinutes,
            @NotNull(message = "Enter the deposit, or 0.")
            @Min(value = 0, message = "This cannot be negative.")
            @Max(value = 100_000_000_000L, message = "This amount is too large.") Long depositMinor) {
    }

    record NewUnit(@NotNull(message = CODE_HELP) @Pattern(regexp = CODE, message = CODE_HELP) String code,
            @NotNull @Size(max = 60, message = "Use 60 characters or fewer.") String serialNumber) {
    }

    record UnitChange(@NotNull Long version,
            @NotNull(message = CODE_HELP) @Pattern(regexp = CODE, message = CODE_HELP) String code,
            @NotNull @Size(max = 60, message = "Use 60 characters or fewer.") String serialNumber,
            @NotNull(message = "Choose a state.") Unit.ServiceState serviceState) {
    }

    private final Catalogue catalogue;

    CatalogueController(Catalogue catalogue) {
        this.catalogue = catalogue;
    }

    @GetMapping("/models")
    List<Catalogue.ModelSummary> list(@AuthenticationPrincipal CurrentStaff staff) {
        return catalogue.list(staff);
    }

    @GetMapping("/models/{id}")
    Catalogue.ModelView get(@AuthenticationPrincipal CurrentStaff staff, @PathVariable UUID id) {
        return catalogue.get(staff, id);
    }

    @PostMapping("/models")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("hasRole('OWNER')")
    Catalogue.ModelView add(@AuthenticationPrincipal CurrentStaff staff, @Valid @RequestBody NewModel form) {
        return catalogue.addModel(staff, form.name().strip(), form.description().strip(),
                form.prepMinutes(), form.depositMinor());
    }

    @PutMapping("/models/{id}")
    @PreAuthorize("hasRole('OWNER')")
    Catalogue.ModelView change(@AuthenticationPrincipal CurrentStaff staff, @PathVariable UUID id,
            @Valid @RequestBody ModelChange form) {
        return catalogue.changeModel(staff, id, form.version(), form.name().strip(),
                form.description().strip(), form.prepMinutes(), form.depositMinor());
    }

    @PostMapping("/models/{id}/units")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("hasRole('OWNER')")
    Catalogue.UnitView addUnit(@AuthenticationPrincipal CurrentStaff staff, @PathVariable UUID id,
            @Valid @RequestBody NewUnit form) {
        return catalogue.addUnit(staff, id, form.code(), form.serialNumber().strip());
    }

    @PutMapping("/units/{id}")
    @PreAuthorize("hasRole('OWNER')")
    Catalogue.UnitView changeUnit(@AuthenticationPrincipal CurrentStaff staff, @PathVariable UUID id,
            @Valid @RequestBody UnitChange form) {
        return catalogue.changeUnit(staff, id, form.version(), form.code(), form.serialNumber().strip(),
                form.serviceState());
    }
}
