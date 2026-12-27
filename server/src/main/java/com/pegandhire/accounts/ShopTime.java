package com.pegandhire.accounts;

import com.pegandhire.shared.CurrentStaff;
import com.pegandhire.shared.Refused;
import java.time.LocalDateTime;
import java.time.OffsetDateTime;
import java.time.ZoneId;
import java.time.ZoneOffset;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;

/**
 * Staff type and read the time on the shop's own clock, wherever their
 * computer thinks it is. The database stores the exact moment.
 */
@Service
public class ShopTime {

    private final JdbcClient jdbc;

    ShopTime(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    public ZoneId zone(CurrentStaff staff) {
        return ZoneId.of(jdbc.sql("select time_zone from shop where id = ?")
                .param(staff.shopId()).query(String.class).single());
    }

    /** When clocks go back, an hour happens twice. The first one is used. */
    public static OffsetDateTime moment(LocalDateTime local, ZoneId zone, String field) {
        if (zone.getRules().getValidOffsets(local).isEmpty()) {
            throw new Refused(HttpStatus.BAD_REQUEST, field,
                    "The clocks go forward then, so this time does not exist. Choose another time.");
        }
        return local.atZone(zone).toInstant().atOffset(ZoneOffset.UTC);
    }
}
