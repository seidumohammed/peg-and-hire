package com.pegandhire.accounts;

import com.pegandhire.shared.CurrentStaff;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

/** Records who did what. Joins the caller's transaction, so both are saved or neither. */
@Service
public class ActivityLog {

    private final JdbcClient jdbc;

    ActivityLog(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    @Transactional(propagation = Propagation.MANDATORY)
    public void record(CurrentStaff staff, String action, String subject) {
        jdbc.sql("insert into activity (shop_id, staff_id, action, subject) values (?, ?, ?, ?)")
                .params(staff.shopId(), staff.staffId(), action, subject)
                .update();
    }
}
