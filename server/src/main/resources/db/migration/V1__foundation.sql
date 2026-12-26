-- Accounts, equipment and the rules that keep shops apart.

CREATE TABLE shop (
    id          uuid PRIMARY KEY,
    name        text NOT NULL CHECK (length(name) BETWEEN 1 AND 80),
    slug        text NOT NULL,
    time_zone   text NOT NULL,
    currency    text NOT NULL CHECK (currency ~ '^[A-Z]{3}$'),
    created_at  timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT shop_slug_unique UNIQUE (slug)
);

CREATE TABLE staff_member (
    id             uuid PRIMARY KEY,
    shop_id        uuid NOT NULL REFERENCES shop (id),
    name           text NOT NULL CHECK (length(name) BETWEEN 1 AND 80),
    email          text NOT NULL CHECK (email = lower(email)),
    role           text NOT NULL CHECK (role IN ('OWNER', 'COUNTER', 'WORKSHOP')),
    password_hash  text NOT NULL,
    active         boolean NOT NULL DEFAULT true,
    created_at     timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT staff_email_unique UNIQUE (email),
    UNIQUE (shop_id, id)
);

CREATE TABLE invitation (
    id           uuid PRIMARY KEY,
    shop_id      uuid NOT NULL REFERENCES shop (id),
    name         text NOT NULL CHECK (length(name) BETWEEN 1 AND 80),
    email        text NOT NULL CHECK (email = lower(email)),
    role         text NOT NULL CHECK (role IN ('COUNTER', 'WORKSHOP')),
    token_hash   text NOT NULL UNIQUE,
    invited_by   uuid NOT NULL,
    expires_at   timestamptz NOT NULL,
    accepted_at  timestamptz,
    FOREIGN KEY (shop_id, invited_by) REFERENCES staff_member (shop_id, id)
);
CREATE INDEX invitation_shop ON invitation (shop_id);

CREATE TABLE activity (
    id           bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    shop_id      uuid NOT NULL REFERENCES shop (id),
    staff_id     uuid NOT NULL,
    action       text NOT NULL,
    subject      text NOT NULL,
    happened_at  timestamptz NOT NULL DEFAULT now(),
    FOREIGN KEY (shop_id, staff_id) REFERENCES staff_member (shop_id, id)
);
CREATE INDEX activity_recent ON activity (shop_id, id DESC);

CREATE TABLE equipment_model (
    id             uuid PRIMARY KEY,
    shop_id        uuid NOT NULL REFERENCES shop (id),
    name           text NOT NULL CHECK (length(name) BETWEEN 1 AND 100),
    description    text NOT NULL DEFAULT '' CHECK (length(description) <= 1000),
    prep_minutes   integer NOT NULL CHECK (prep_minutes BETWEEN 0 AND 10080),
    deposit_minor  bigint NOT NULL CHECK (deposit_minor BETWEEN 0 AND 100000000000),
    version        bigint NOT NULL,
    created_at     timestamptz NOT NULL DEFAULT now(),
    UNIQUE (shop_id, id)
);
CREATE UNIQUE INDEX model_name_unique ON equipment_model (shop_id, lower(name));

CREATE TABLE unit (
    id             uuid PRIMARY KEY,
    shop_id        uuid NOT NULL REFERENCES shop (id),
    model_id       uuid NOT NULL,
    code           text NOT NULL CHECK (code ~ '^[A-Z0-9][A-Z0-9-]{0,19}$'),
    serial_number  text NOT NULL DEFAULT '' CHECK (length(serial_number) <= 60),
    service_state  text NOT NULL CHECK (service_state IN ('IN_SERVICE', 'RETIRED', 'LOST')),
    version        bigint NOT NULL,
    created_at     timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT unit_code_unique UNIQUE (shop_id, code),
    UNIQUE (shop_id, id),
    -- The shop is part of the link, so a unit cannot join another shop's model.
    FOREIGN KEY (shop_id, model_id) REFERENCES equipment_model (shop_id, id)
);
CREATE INDEX unit_model ON unit (shop_id, model_id);

-- Limits on repeated tries. Keys are hashed, so no email is stored here.
CREATE TABLE attempt (
    key           text PRIMARY KEY,
    window_start  timestamptz NOT NULL,
    tries         integer NOT NULL
);

-- Spring Session tables, as published with the library.
CREATE TABLE spring_session (
    primary_id             char(36) NOT NULL PRIMARY KEY,
    session_id             char(36) NOT NULL,
    creation_time          bigint NOT NULL,
    last_access_time       bigint NOT NULL,
    max_inactive_interval  integer NOT NULL,
    expiry_time            bigint NOT NULL,
    principal_name         varchar(100)
);
CREATE UNIQUE INDEX spring_session_ix1 ON spring_session (session_id);
CREATE INDEX spring_session_ix2 ON spring_session (expiry_time);
CREATE INDEX spring_session_ix3 ON spring_session (principal_name);
CREATE TABLE spring_session_attributes (
    session_primary_id  char(36) NOT NULL REFERENCES spring_session (primary_id) ON DELETE CASCADE,
    attribute_name      varchar(200) NOT NULL,
    attribute_bytes     bytea NOT NULL,
    PRIMARY KEY (session_primary_id, attribute_name)
);

-- Row security. Without a current shop the comparison is null, so no rows show.
CREATE FUNCTION current_shop() RETURNS uuid LANGUAGE sql STABLE
    RETURN nullif(current_setting('app.shop_id', true), '')::uuid;

ALTER TABLE shop ENABLE ROW LEVEL SECURITY;
CREATE POLICY own_shop ON shop USING (id = current_shop());
ALTER TABLE staff_member ENABLE ROW LEVEL SECURITY;
CREATE POLICY own_shop ON staff_member USING (shop_id = current_shop());
ALTER TABLE invitation ENABLE ROW LEVEL SECURITY;
CREATE POLICY own_shop ON invitation USING (shop_id = current_shop());
ALTER TABLE activity ENABLE ROW LEVEL SECURITY;
CREATE POLICY own_shop ON activity USING (shop_id = current_shop());
ALTER TABLE equipment_model ENABLE ROW LEVEL SECURITY;
CREATE POLICY own_shop ON equipment_model USING (shop_id = current_shop());
ALTER TABLE unit ENABLE ROW LEVEL SECURITY;
CREATE POLICY own_shop ON unit USING (shop_id = current_shop());

-- Three narrow questions that must be asked before a shop is known.
CREATE FUNCTION find_sign_in(wanted text)
    RETURNS TABLE (staff_id uuid, shop_id uuid, name text, role text, password_hash text)
    LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp
    AS $$ SELECT s.id, s.shop_id, s.name, s.role, s.password_hash
          FROM staff_member s WHERE s.email = wanted AND s.active $$;

CREATE FUNCTION find_invitation(wanted text)
    RETURNS TABLE (invitation_id uuid, shop_id uuid, shop_name text)
    LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp
    AS $$ SELECT i.id, i.shop_id, s.name FROM invitation i JOIN shop s ON s.id = i.shop_id
          WHERE i.token_hash = wanted AND i.accepted_at IS NULL AND i.expires_at > now() $$;

CREATE FUNCTION slug_taken(wanted text) RETURNS boolean
    LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp
    AS $$ SELECT EXISTS (SELECT 1 FROM shop WHERE slug = wanted) $$;

REVOKE ALL ON FUNCTION find_sign_in(text), find_invitation(text), slug_taken(text) FROM PUBLIC;

-- The website's user gets only what each table needs.
GRANT USAGE ON SCHEMA public TO peg_app;
GRANT EXECUTE ON FUNCTION current_shop(), find_sign_in(text), find_invitation(text), slug_taken(text) TO peg_app;
GRANT SELECT, INSERT, UPDATE ON shop, staff_member, invitation, equipment_model, unit TO peg_app;
GRANT SELECT, INSERT ON activity TO peg_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON attempt, spring_session, spring_session_attributes TO peg_app;
