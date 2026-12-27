-- Customers, bookings, and the rule that one item is never booked twice.

-- Lets a rule compare "same unit" and "overlapping time" together.
CREATE EXTENSION IF NOT EXISTS btree_gist;

ALTER TABLE shop ADD COLUMN last_booking_number integer NOT NULL DEFAULT 0;

CREATE TABLE customer (
    id          uuid PRIMARY KEY,
    shop_id     uuid NOT NULL REFERENCES shop (id),
    name        text NOT NULL CHECK (length(name) BETWEEN 1 AND 100),
    phone       text NOT NULL DEFAULT '' CHECK (length(phone) <= 30),
    email       text NOT NULL DEFAULT '' CHECK (length(email) <= 200),
    version     bigint NOT NULL DEFAULT 0,
    created_at  timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT customer_reachable CHECK (phone <> '' OR email <> ''),
    UNIQUE (shop_id, id)
);
CREATE INDEX customer_name ON customer (shop_id, lower(name));

-- A booking starts as a hold: items are kept for a short time while staff
-- fill in the rest. It then has no number and no customer.
CREATE TABLE booking (
    id           uuid PRIMARY KEY,
    shop_id      uuid NOT NULL REFERENCES shop (id),
    number       integer,
    customer_id  uuid,
    state        text NOT NULL CHECK (state IN ('HELD', 'CONFIRMED', 'CANCELLED')),
    starts_at    timestamptz NOT NULL,
    ends_at      timestamptz NOT NULL,
    expires_at   timestamptz,
    note         text NOT NULL DEFAULT '' CHECK (length(note) <= 1000),
    version      bigint NOT NULL DEFAULT 0,
    created_by   uuid NOT NULL,
    created_at   timestamptz NOT NULL DEFAULT now(),
    CHECK (starts_at < ends_at),
    CONSTRAINT hold_or_booking CHECK (
        (state = 'HELD' AND expires_at IS NOT NULL AND number IS NULL AND customer_id IS NULL)
        OR (state <> 'HELD' AND expires_at IS NULL AND number IS NOT NULL AND customer_id IS NOT NULL)),
    UNIQUE (shop_id, id),
    UNIQUE (shop_id, number),
    FOREIGN KEY (shop_id, customer_id) REFERENCES customer (shop_id, id),
    FOREIGN KEY (shop_id, created_by) REFERENCES staff_member (shop_id, id)
);
CREATE INDEX booking_starts ON booking (shop_id, starts_at, id);
CREATE INDEX booking_ends ON booking (shop_id, ends_at);
CREATE INDEX booking_customer ON booking (shop_id, customer_id);
CREATE INDEX booking_holds ON booking (shop_id, expires_at) WHERE state = 'HELD';

-- One line for each item. The name is copied, so a later change does not alter it.
CREATE TABLE booking_line (
    id          uuid PRIMARY KEY,
    shop_id     uuid NOT NULL REFERENCES shop (id),
    booking_id  uuid NOT NULL,
    model_id    uuid NOT NULL,
    model_name  text NOT NULL,
    UNIQUE (shop_id, id),
    FOREIGN KEY (shop_id, booking_id) REFERENCES booking (shop_id, id) ON DELETE CASCADE,
    FOREIGN KEY (shop_id, model_id) REFERENCES equipment_model (shop_id, id)
);
CREATE INDEX booking_line_booking ON booking_line (shop_id, booking_id);

-- When each unit is taken, including the preparation time after a hire.
CREATE TABLE unit_calendar (
    id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    shop_id          uuid NOT NULL REFERENCES shop (id),
    unit_id          uuid NOT NULL,
    booking_line_id  uuid NOT NULL,
    period           tstzrange NOT NULL,
    -- From and including the start, up to but not including the end.
    CONSTRAINT period_shape CHECK (NOT isempty(period) AND lower_inc(period) AND NOT upper_inc(period)
        AND NOT lower_inf(period) AND NOT upper_inf(period)),
    CONSTRAINT unit_calendar_no_overlap EXCLUDE USING gist (unit_id WITH =, period WITH &&),
    UNIQUE (shop_id, booking_line_id),
    FOREIGN KEY (shop_id, unit_id) REFERENCES unit (shop_id, id),
    FOREIGN KEY (shop_id, booking_line_id) REFERENCES booking_line (shop_id, id) ON DELETE CASCADE
);
CREATE INDEX unit_calendar_shop ON unit_calendar USING gist (shop_id, period);

ALTER TABLE customer ENABLE ROW LEVEL SECURITY;
CREATE POLICY own_shop ON customer USING (shop_id = current_shop());
ALTER TABLE booking ENABLE ROW LEVEL SECURITY;
CREATE POLICY own_shop ON booking USING (shop_id = current_shop());
-- A real booking is cancelled, never deleted. Only a hold may disappear.
CREATE POLICY only_holds_are_deleted ON booking AS RESTRICTIVE FOR DELETE USING (state = 'HELD');
ALTER TABLE booking_line ENABLE ROW LEVEL SECURITY;
CREATE POLICY own_shop ON booking_line USING (shop_id = current_shop());
ALTER TABLE unit_calendar ENABLE ROW LEVEL SECURITY;
CREATE POLICY own_shop ON unit_calendar USING (shop_id = current_shop());

GRANT SELECT, INSERT, UPDATE ON customer TO peg_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON booking TO peg_app;
GRANT SELECT, INSERT, DELETE ON booking_line, unit_calendar TO peg_app;
