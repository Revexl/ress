-- Learner state: who's enrolled in what, and how far they've got.
--
-- user_id is the RESS Principal.sub (Portal UUID). RTP does NOT have its
-- own user table — Portal is the identity source of truth
-- (locked-decisions #5, #9). We store user_id as UUID for the id
-- match + user_email for readable audit trails without a JOIN.

CREATE TABLE enrollments (
    id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id        UUID NOT NULL,           -- Portal PortalUser.id
    user_email     TEXT NOT NULL,           -- denormalized for audit readability
    track_id       UUID NOT NULL REFERENCES tracks(id) ON DELETE CASCADE,
    status         TEXT NOT NULL DEFAULT 'active',   -- 'active' | 'completed' | 'withdrawn'
    source         TEXT NOT NULL DEFAULT 'manual',   -- 'manual' | 'license' | 'partner' | 'compliance'
    source_ref     TEXT,                    -- e.g. ELS License._id when source='license'
    assigned_by    UUID,                    -- Portal user who did the assign
    enrolled_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    completed_at   TIMESTAMPTZ,
    withdrawn_at   TIMESTAMPTZ,

    CONSTRAINT enrollments_unique_user_track UNIQUE (user_id, track_id)
);
CREATE INDEX enrollments_user_idx     ON enrollments (user_id);
CREATE INDEX enrollments_track_idx    ON enrollments (track_id);
CREATE INDEX enrollments_status_idx   ON enrollments (status);

-- Per-lesson progress. Written on every lesson view + explicit mark-done.
-- Absence = never opened. `status='completed'` = read all the way through
-- OR explicitly marked done. `seconds_spent` accumulates across sessions
-- (client sends deltas so long idle periods don't inflate it).
CREATE TABLE progress (
    id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id        UUID NOT NULL,
    lesson_id      UUID NOT NULL REFERENCES lessons(id) ON DELETE CASCADE,
    status         TEXT NOT NULL DEFAULT 'in_progress',   -- 'in_progress' | 'completed'
    seconds_spent  INT  NOT NULL DEFAULT 0,
    started_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    last_seen_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    completed_at   TIMESTAMPTZ,

    CONSTRAINT progress_unique_user_lesson UNIQUE (user_id, lesson_id)
);
CREATE INDEX progress_user_idx   ON progress (user_id);
CREATE INDEX progress_lesson_idx ON progress (lesson_id);
