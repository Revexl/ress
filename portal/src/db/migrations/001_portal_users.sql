-- Portal user directory. This is the RESS identity source of truth.
-- Every other service (ELS, RTP, MarketForge, Content Suite) resolves a
-- token issued here back to a PortalUser via the `sub` claim.
--
-- `client_id` and `partner_id` are optional pointers into ELS's Client
-- collection and RMP's Partner (which lives in MarketForge). Neither
-- is a hard FK — they cross service boundaries and reference Mongo /
-- another Postgres. Federation-by-id, not by schema.

CREATE TABLE portal_users (
    id                   UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    email                TEXT NOT NULL,
    email_normalized     TEXT NOT NULL,        -- lowercased for lookup
    password_hash        TEXT NOT NULL,        -- bcrypt
    display_name         TEXT,
    is_active            BOOLEAN NOT NULL DEFAULT TRUE,
    must_change_password BOOLEAN NOT NULL DEFAULT FALSE,
    password_changed_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    -- RESS-level roles (admin | manager | learner | partner_admin | ...).
    -- Product-specific roles live in product_access.
    roles                TEXT[]  NOT NULL DEFAULT '{}',

    -- Which portfolio products this user can touch and at what role.
    -- Shape: [{ "product": "ancorh", "roles": ["licenseAdmin"] }, ...]
    product_access       JSONB   NOT NULL DEFAULT '[]',

    -- Optional cross-service linkages. NULL means "not tied to one".
    client_id            TEXT,  -- ELS Client._id (Mongo ObjectId as string)
    partner_id           TEXT,  -- MarketForge Partner id (once P7 lands)

    created_at           TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at           TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT portal_users_email_unique UNIQUE (email_normalized)
);

CREATE INDEX portal_users_client_id_idx  ON portal_users (client_id)  WHERE client_id  IS NOT NULL;
CREATE INDEX portal_users_partner_id_idx ON portal_users (partner_id) WHERE partner_id IS NOT NULL;

-- Session tracking: not JWT blacklist (JWTs are stateless and short-lived
-- by design). This is per-user "when did we last see them" so admins can
-- see stale accounts. Written on each successful login.
ALTER TABLE portal_users ADD COLUMN last_login_at TIMESTAMPTZ;
ALTER TABLE portal_users ADD COLUMN last_login_ip TEXT;
