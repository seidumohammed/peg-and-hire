package com.pegandhire.accounts;

import com.pegandhire.shared.Refused;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

/** Counts tries in the database, so a restart or a second copy cannot reset them. */
@Component
class AttemptLimiter {

    private final JdbcClient jdbc;

    AttemptLimiter(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    /** Its own transaction, so a failed sign-in still counts. */
    @Transactional(propagation = Propagation.REQUIRES_NEW, noRollbackFor = Refused.class)
    public void count(String kind, String value, int limit, int minutes) {
        int tries = jdbc.sql("""
                insert into attempt (key, window_start, tries) values (:key, now(), 1)
                on conflict (key) do update set
                    tries = case when attempt.window_start < now() - make_interval(mins => :minutes)
                                 then 1 else attempt.tries + 1 end,
                    window_start = case when attempt.window_start < now() - make_interval(mins => :minutes)
                                 then now() else attempt.window_start end
                returning tries""")
                .param("key", Tokens.hash(kind + ":" + value))
                .param("minutes", minutes)
                .query(Integer.class).single();
        if (tries > limit) {
            throw new Refused(HttpStatus.TOO_MANY_REQUESTS, null,
                    "Too many tries. Please wait " + minutes + " minutes and try again.");
        }
    }

    @Transactional
    public void clear(String kind, String value) {
        jdbc.sql("delete from attempt where key = ? or window_start < now() - interval '1 day'")
                .param(Tokens.hash(kind + ":" + value)).update();
    }
}
