-- Shared audit events. @ress/audit sinks its writes here; every service
-- can query it for "who touched X across the whole RESS surface".
--
-- Cross-service audit lives in the Portal DB because Portal is the identity
-- source of truth — actor_id references portal_users. Non-portal actors
-- (e.g. legacy ELS-issued tokens that predate Portal) get NULL actor_id
-- and carry actor_email instead.

CREATE TABLE audit_events (
    id            BIGSERIAL PRIMARY KEY,
    service       TEXT        NOT NULL,    -- 'els' | 'rtp' | 'portal' | ...
    action        TEXT        NOT NULL,    -- 'license.issued' | 'user.role.granted' | ...
    actor_id      UUID,                    -- portal_users.id if resolvable
    actor_email   TEXT,                    -- always populated when known
    target_type   TEXT,                    -- 'License' | 'Track' | 'User' | ...
    target_id     TEXT,                    -- entity id (string — cross-DB)
    changes       JSONB       NOT NULL DEFAULT '{}',
    context       JSONB       NOT NULL DEFAULT '{}',    -- ip, userAgent, requestId, ...
    created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX audit_events_service_idx     ON audit_events (service);
CREATE INDEX audit_events_action_idx      ON audit_events (action);
CREATE INDEX audit_events_actor_id_idx    ON audit_events (actor_id) WHERE actor_id IS NOT NULL;
CREATE INDEX audit_events_target_idx      ON audit_events (target_type, target_id);
CREATE INDEX audit_events_created_at_idx  ON audit_events (created_at DESC);
