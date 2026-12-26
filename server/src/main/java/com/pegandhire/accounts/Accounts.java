package com.pegandhire.accounts;

import com.pegandhire.shared.CurrentStaff;
import com.pegandhire.shared.Refused;
import com.pegandhire.shared.Role;
import com.pegandhire.shared.ShopContext;
import java.text.Normalizer;
import java.time.DateTimeException;
import java.time.ZoneId;
import java.util.Currency;
import java.util.List;
import java.util.Locale;
import java.util.Optional;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.session.FindByIndexNameSessionRepository;
import org.springframework.session.Session;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionTemplate;

/** Shops, staff and invitations. */
@Service
class Accounts {

    record ShopView(String name, String slug, String timeZone, String currency) {
    }

    record StaffView(UUID id, String name, String email, Role role, boolean active) {
    }

    record InvitationView(UUID id, String name, String email, Role role) {
    }

    record InvitationDetails(UUID id, UUID shopId, String shopName, String name, String email, Role role) {
    }

    private record SignInRow(UUID staffId, UUID shopId, String name, Role role, String passwordHash) {
    }

    private record InvitationKey(UUID invitationId, UUID shopId, String shopName) {
    }

    private final JdbcClient jdbc;
    private final PasswordEncoder passwords;
    private final ActivityLog activity;
    private final TransactionTemplate transaction;
    private final FindByIndexNameSessionRepository<? extends Session> sessions;
    /** Compared when an email is unknown, so the answer takes the same time. */
    private final String unusedHash;

    Accounts(JdbcClient jdbc, PasswordEncoder passwords, ActivityLog activity,
            PlatformTransactionManager transactions, FindByIndexNameSessionRepository<? extends Session> sessions) {
        this.jdbc = jdbc;
        this.passwords = passwords;
        this.activity = activity;
        this.transaction = new TransactionTemplate(transactions);
        this.sessions = sessions;
        this.unusedHash = passwords.encode(Tokens.create());
    }

    CurrentStaff signUp(String shopName, String timeZone, String currency, String name, String email,
            String password) {
        checkTimeZone(timeZone);
        checkCurrency(currency);
        UUID shopId = UUID.randomUUID();
        var owner = new CurrentStaff(UUID.randomUUID(), shopId, name, email, Role.OWNER);
        String hash = passwords.encode(password);
        return ShopContext.callAs(shopId, () -> transaction.execute(status -> {
            jdbc.sql("insert into shop (id, name, slug, time_zone, currency) values (?, ?, ?, ?, ?)")
                    .params(shopId, shopName, freeSlug(shopName), timeZone, currency).update();
            insertStaff(owner, hash);
            activity.record(owner, "shop.created", shopName);
            return owner;
        }));
    }

    Optional<CurrentStaff> signIn(String email, String password) {
        var found = jdbc.sql("select * from find_sign_in(?)").param(email).query(SignInRow.class).optional();
        boolean correct = passwords.matches(password, found.map(SignInRow::passwordHash).orElse(unusedHash));
        return found.filter(row -> correct)
                .map(row -> new CurrentStaff(row.staffId(), row.shopId(), row.name(), email, row.role()));
    }

    @Transactional(readOnly = true)
    public ShopView shop(CurrentStaff staff) {
        return jdbc.sql("select name, slug, time_zone, currency from shop where id = ?")
                .param(staff.shopId()).query(ShopView.class).single();
    }

    @Transactional(readOnly = true)
    public List<StaffView> staff(CurrentStaff owner) {
        return jdbc.sql("""
                select id, name, email, role, active from staff_member
                where shop_id = ? order by active desc, lower(name)""")
                .param(owner.shopId()).query(StaffView.class).list();
    }

    @Transactional(readOnly = true)
    public List<InvitationView> openInvitations(CurrentStaff owner) {
        return jdbc.sql("""
                select id, name, email, role from invitation
                where shop_id = ? and accepted_at is null and expires_at > now() order by lower(name)""")
                .param(owner.shopId()).query(InvitationView.class).list();
    }

    /** Returns the secret for the link. Only its hash is kept, so it is shown once. */
    @Transactional
    public String invite(CurrentStaff owner, String name, String email, Role role) {
        if (role == Role.OWNER) {
            throw new Refused(HttpStatus.BAD_REQUEST, "role", "Choose counter or workshop.");
        }
        String token = Tokens.create();
        // A new link for the same person replaces the old one.
        jdbc.sql("""
                update invitation set expires_at = now()
                where shop_id = ? and email = ? and accepted_at is null""")
                .params(owner.shopId(), email).update();
        jdbc.sql("""
                insert into invitation (id, shop_id, name, email, role, token_hash, invited_by, expires_at)
                values (?, ?, ?, ?, ?, ?, ?, now() + interval '7 days')""")
                .params(UUID.randomUUID(), owner.shopId(), name, email, role.name(), Tokens.hash(token),
                        owner.staffId())
                .update();
        activity.record(owner, "staff.invited", name);
        return token;
    }

    InvitationDetails invitation(String token) {
        InvitationKey key = findInvitation(token);
        return ShopContext.callAs(key.shopId(), () -> transaction.execute(status -> details(key, false)));
    }

    CurrentStaff acceptInvitation(String token, String password) {
        InvitationKey key = findInvitation(token);
        String hash = passwords.encode(password);
        return ShopContext.callAs(key.shopId(), () -> transaction.execute(status -> {
            InvitationDetails invitation = details(key, true);
            var joined = new CurrentStaff(UUID.randomUUID(), key.shopId(), invitation.name(),
                    invitation.email(), invitation.role());
            insertStaff(joined, hash);
            jdbc.sql("update invitation set accepted_at = now() where shop_id = ? and id = ?")
                    .params(key.shopId(), key.invitationId()).update();
            activity.record(joined, "staff.joined", joined.displayName());
            return joined;
        }));
    }

    void remove(CurrentStaff owner, UUID staffId) {
        if (owner.staffId().equals(staffId)) {
            throw new Refused(HttpStatus.CONFLICT, null, "You cannot remove yourself.");
        }
        transaction.executeWithoutResult(status -> {
            String name = jdbc.sql("""
                    update staff_member set active = false
                    where shop_id = ? and id = ? and active returning name""")
                    .params(owner.shopId(), staffId).query(String.class).optional()
                    .orElseThrow(Refused::notFound);
            activity.record(owner, "staff.removed", name);
        });
        // After the change is saved, so nobody can sign in again in between.
        sessions.findByPrincipalName(staffId.toString()).keySet().forEach(sessions::deleteById);
    }

    private void insertStaff(CurrentStaff person, String hash) {
        jdbc.sql("""
                insert into staff_member (id, shop_id, name, email, role, password_hash)
                values (?, ?, ?, ?, ?, ?)""")
                .params(person.staffId(), person.shopId(), person.displayName(), person.email(),
                        person.role().name(), hash)
                .update();
    }

    private InvitationKey findInvitation(String token) {
        return jdbc.sql("select * from find_invitation(?)").param(Tokens.hash(token))
                .query(InvitationKey.class).optional().orElseThrow(Accounts::linkEnded);
    }

    /** With a lock, a second use of the same link waits and is then refused. */
    private InvitationDetails details(InvitationKey key, boolean lock) {
        return jdbc.sql("""
                select name, email, role from invitation
                where shop_id = ? and id = ? and accepted_at is null""" + (lock ? " for update" : ""))
                .params(key.shopId(), key.invitationId())
                .query((row, index) -> new InvitationDetails(key.invitationId(), key.shopId(), key.shopName(),
                        row.getString("name"), row.getString("email"), Role.valueOf(row.getString("role"))))
                .optional().orElseThrow(Accounts::linkEnded);
    }

    private static Refused linkEnded() {
        return new Refused(HttpStatus.NOT_FOUND, null,
                "This link has been used or has expired. Ask the shop owner for a new one.");
    }

    private String freeSlug(String shopName) {
        String plain = Normalizer.normalize(shopName, Normalizer.Form.NFD).replaceAll("\\p{M}", "")
                .toLowerCase(Locale.ROOT).replaceAll("[^a-z0-9]+", "-").replaceAll("^-|-$", "");
        String base = plain.isEmpty() ? "shop" : plain;
        // Two shops with one name can sign up at once. The second waits here for the first.
        jdbc.sql("select pg_advisory_xact_lock(hashtext(?))").param(base).query((row, index) -> 0).single();
        boolean taken = jdbc.sql("select slug_taken(?)").param(base).query(Boolean.class).single();
        return taken ? base + "-" + UUID.randomUUID().toString().substring(0, 8) : base;
    }

    private static void checkTimeZone(String timeZone) {
        try {
            ZoneId.of(timeZone);
        } catch (DateTimeException unknown) {
            throw new Refused(HttpStatus.BAD_REQUEST, "timeZone", "Choose a time zone from the list.");
        }
    }

    private static void checkCurrency(String currency) {
        try {
            Currency.getInstance(currency);
        } catch (IllegalArgumentException unknown) {
            throw new Refused(HttpStatus.BAD_REQUEST, "currency", "Choose a currency from the list.");
        }
    }
}
