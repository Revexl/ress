-- Exams + attempts (P5.3). An exam belongs to a track; a learner takes
-- attempts against it; each attempt is graded and stored. Questions are
-- JSONB so the shape can grow (short-answer + code today are stubs;
-- MCQ + multi_select + true_false auto-grade).

CREATE TABLE exams (
    id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    track_id            UUID NOT NULL REFERENCES tracks(id) ON DELETE CASCADE,
    slug                TEXT NOT NULL,               -- unique per track: 'final', 'module-3-check'
    title               TEXT NOT NULL,
    description         TEXT,
    -- Shape of a question:
    --   { id, type: 'mcq'|'multi_select'|'true_false'|'short_answer',
    --     prompt, choices?: string[], correct: string|string[],
    --     points: number, explain?: string }
    questions           JSONB NOT NULL DEFAULT '[]',
    time_limit_minutes  INT,
    attempts_allowed    INT NOT NULL DEFAULT 3,      -- 0 = unlimited
    passing_score_pct   INT NOT NULL DEFAULT 70,
    is_published        BOOLEAN NOT NULL DEFAULT FALSE,
    created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT exams_track_slug_unique UNIQUE (track_id, slug)
);
CREATE INDEX exams_track_idx ON exams (track_id);

CREATE TABLE attempts (
    id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    exam_id          UUID NOT NULL REFERENCES exams(id) ON DELETE CASCADE,
    user_id          UUID NOT NULL,
    user_email       TEXT NOT NULL,
    started_at       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    submitted_at     TIMESTAMPTZ,
    -- Shape: { <questionId>: <answer — string or string[]> }
    answers          JSONB NOT NULL DEFAULT '{}',
    -- Per-question grading result — see grader.js
    per_question     JSONB NOT NULL DEFAULT '{}',
    total_points     INT,
    earned_points    INT,
    score_pct        INT,                            -- rounded
    passed           BOOLEAN,
    needs_manual     BOOLEAN NOT NULL DEFAULT FALSE, -- true when short_answer questions exist
    created_at       TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX attempts_exam_idx        ON attempts (exam_id);
CREATE INDEX attempts_user_idx        ON attempts (user_id);
CREATE INDEX attempts_user_exam_idx   ON attempts (user_id, exam_id);
CREATE INDEX attempts_submitted_idx   ON attempts (submitted_at DESC) WHERE submitted_at IS NOT NULL;
