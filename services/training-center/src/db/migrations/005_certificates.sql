-- Certificates (P5.4 + P5.5). One row = one issuance to one user for
-- one track. credential_id is the public handle (short, URL-safe,
-- unique) — the verifier endpoint at GET /api/verify/:credentialId
-- looks up by this field.

CREATE TABLE certificates (
    id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    credential_id     TEXT NOT NULL UNIQUE,     -- e.g. 'RXL-A9F3-K2P7'
    user_id           UUID NOT NULL,
    user_email        TEXT NOT NULL,
    user_display_name TEXT,
    track_id          UUID NOT NULL REFERENCES tracks(id) ON DELETE CASCADE,
    track_slug        TEXT NOT NULL,            -- snapshot — track can be renamed
    track_title       TEXT NOT NULL,
    product_key       TEXT NOT NULL,            -- snapshot
    passing_score_pct INT,                      -- what they needed
    achieved_score_pct INT,                     -- what they got (from best passing attempt)
    issued_at         TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    expires_at        TIMESTAMPTZ,              -- NULL = never expires
    pdf_path          TEXT,                     -- server-side path; served through /api/certificates/:id/pdf
    signature         TEXT,                     -- HMAC over credential fields for tamper-detection
    revoked_at        TIMESTAMPTZ,
    revoke_reason     TEXT,
    created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    -- Only one active cert per (user, track). A re-issuance (e.g. after
    -- track content overhaul) revokes the old one and inserts a new one.
    CONSTRAINT certificates_user_track_active_unique EXCLUDE (user_id WITH =, track_id WITH =) WHERE (revoked_at IS NULL)
);
CREATE INDEX certificates_user_idx     ON certificates (user_id);
CREATE INDEX certificates_track_idx    ON certificates (track_id);
CREATE INDEX certificates_credential_idx ON certificates (credential_id);
