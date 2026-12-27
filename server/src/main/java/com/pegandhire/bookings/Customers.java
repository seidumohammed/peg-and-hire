package com.pegandhire.bookings;

import com.pegandhire.accounts.ActivityLog;
import com.pegandhire.shared.CurrentStaff;
import com.pegandhire.shared.Refused;
import java.util.List;
import java.util.UUID;
import org.springframework.dao.OptimisticLockingFailureException;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** The people who hire. Only a name, a phone number and an email are kept. */
@Service
class Customers {

    record Details(String name, String phone, String email) {
    }

    record CustomerView(UUID id, String name, String phone, String email, long version) {
    }

    private final JdbcClient jdbc;
    private final ActivityLog activity;

    Customers(JdbcClient jdbc, ActivityLog activity) {
        this.jdbc = jdbc;
        this.activity = activity;
    }

    /** Looks in names, emails and phone numbers. Spaces in a phone number do not matter. */
    @Transactional(readOnly = true)
    public List<CustomerView> search(CurrentStaff staff, String text) {
        String digits = text.replaceAll("[^0-9]", "");
        return jdbc.sql("""
                select id, name, phone, email, version from customer
                where shop_id = :shop and (strpos(lower(name), lower(:text)) > 0
                   or strpos(lower(email), lower(:text)) > 0
                   or (length(:digits) >= 3 and strpos(regexp_replace(phone, '[^0-9]', '', 'g'), :digits) > 0))
                order by lower(name), id limit 8""")
                .param("shop", staff.shopId()).param("text", text).param("digits", digits)
                .query(CustomerView.class).list();
    }

    @Transactional
    public CustomerView change(CurrentStaff staff, UUID id, long version, Details details) {
        get(staff, id);
        int changed = jdbc.sql("""
                update customer set name = ?, phone = ?, email = ?, version = version + 1
                where shop_id = ? and id = ? and version = ?""")
                .params(details.name(), details.phone(), details.email(), staff.shopId(), id, version).update();
        if (changed == 0) {
            throw new OptimisticLockingFailureException("Changed since it was read");
        }
        activity.record(staff, "customer.changed", id.toString());
        return get(staff, id);
    }

    UUID add(CurrentStaff staff, Details details) {
        UUID id = UUID.randomUUID();
        jdbc.sql("insert into customer (id, shop_id, name, phone, email) values (?, ?, ?, ?, ?)")
                .params(id, staff.shopId(), details.name(), details.phone(), details.email()).update();
        return id;
    }

    UUID existing(CurrentStaff staff, UUID id) {
        return get(staff, id).id();
    }

    CustomerView get(CurrentStaff staff, UUID id) {
        return jdbc.sql("select id, name, phone, email, version from customer where shop_id = ? and id = ?")
                .params(staff.shopId(), id).query(CustomerView.class).optional().orElseThrow(Refused::notFound);
    }
}
