-- Instructor-led live sessions (P5.1). Provider-agnostic: the row stores
-- which provider hosts the meeting + its provider-side identifier +
-- join URL. Attendance rows come in via a post-session poll of the
-- provider's API (see services/liveSessionPoller when it lands).

CREATE TABLE live_sessions (
    id                     UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    track_id               UUID REFERENCES tracks(id) ON DELETE SET NULL,
    module_id              UUID REFERENCES modules(id) ON DELETE SET NULL,   -- nullable — some sessions span the whole track
    instructor_user_id     UUID NOT NULL,                   -- Portal PortalUser.id
    instructor_email       TEXT NOT NULL,
    title                  TEXT NOT NULL,
    agenda                 TEXT,
    provider               TEXT NOT NULL,                   -- 'zoom' | 'teams' | 'mock'
    provider_meeting_id    TEXT NOT NULL,                   -- provider-side id (unique per provider)
    join_url               TEXT NOT NULL,
    host_url               TEXT,                            -- instructor's join-as-host URL
    recording_url          TEXT,                            -- filled after the session ends
    scheduled_start_at     TIMESTAMPTZ NOT NULL,
    duration_minutes       INT NOT NULL DEFAULT 60,
    status                 TEXT NOT NULL DEFAULT 'scheduled', -- scheduled | live | ended | cancelled
    created_at             TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at             TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX live_sessions_track_idx      ON live_sessions (track_id);
CREATE INDEX live_sessions_instructor_idx ON live_sessions (instructor_user_id);
CREATE INDEX live_sessions_status_idx     ON live_sessions (status);
CREATE INDEX live_sessions_scheduled_idx  ON live_sessions (scheduled_start_at);

-- Per-session attendance, normalized across providers. Populated by the
-- post-session attendance poll. `minutes_attended` is what counts toward
-- lesson completion when a track requires live-session attendance.
CREATE TABLE live_session_attendance (
    id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    live_session_id   UUID NOT NULL REFERENCES live_sessions(id) ON DELETE CASCADE,
    user_id           UUID,                                     -- resolvable Portal user, if their email matched
    user_email        TEXT NOT NULL,
    joined_at         TIMESTAMPTZ,
    left_at           TIMESTAMPTZ,
    minutes_attended  INT NOT NULL DEFAULT 0,
    created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT live_session_attendance_uniq UNIQUE (live_session_id, user_email)
);
CREATE INDEX live_session_attendance_session_idx ON live_session_attendance (live_session_id);
CREATE INDEX live_session_attendance_user_idx    ON live_session_attendance (user_id) WHERE user_id IS NOT NULL;
