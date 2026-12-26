package com.pegandhire.shared;

import java.io.Serializable;
import java.util.UUID;
import org.springframework.security.core.AuthenticatedPrincipal;

/** The signed-in person, kept in the session. */
public record CurrentStaff(UUID staffId, UUID shopId, String displayName, String email, Role role)
        implements AuthenticatedPrincipal, Serializable {

    private static final long serialVersionUID = 1L;

    /** Sessions are found by this name when a person is removed. */
    @Override
    public String getName() {
        return staffId.toString();
    }
}
