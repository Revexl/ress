'use strict';
const db = require('../db');

function _stripCorrectAnswers(questions) {
    // What a learner sees mid-attempt: everything except which answer is right.
    return (questions || []).map(q => {
        const { correct: _c, explain: _e, ...rest } = q;
        return rest;
    });
}

async function findById(id, { includeCorrect = false } = {}) {
    const r = await db.query('SELECT * FROM exams WHERE id = $1', [id]);
    const row = r.rows[0];
    if (!row) return null;
    return {
        id:                row.id,
        trackId:           row.track_id,
        slug:              row.slug,
        title:             row.title,
        description:       row.description,
        questions:         includeCorrect ? row.questions : _stripCorrectAnswers(row.questions),
        timeLimitMinutes:  row.time_limit_minutes,
        attemptsAllowed:   row.attempts_allowed,
        passingScorePct:   row.passing_score_pct,
        isPublished:       row.is_published,
    };
}

async function findBySlug(trackId, slug) {
    const r = await db.query(
        'SELECT id FROM exams WHERE track_id = $1 AND slug = $2',
        [trackId, slug]
    );
    return r.rows[0]?.id || null;
}

async function listForTrack(trackId) {
    const r = await db.query(
        `SELECT id, slug, title, passing_score_pct, is_published
         FROM exams WHERE track_id = $1 ORDER BY slug`,
        [trackId]
    );
    return r.rows.map(row => ({
        id:               row.id,
        slug:             row.slug,
        title:            row.title,
        passingScorePct:  row.passing_score_pct,
        isPublished:      row.is_published,
    }));
}

async function upsert({ trackId, slug, title, description, questions, timeLimitMinutes,
                        attemptsAllowed, passingScorePct, isPublished }) {
    const r = await db.query(
        `INSERT INTO exams (track_id, slug, title, description, questions,
                            time_limit_minutes, attempts_allowed, passing_score_pct, is_published)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)
         ON CONFLICT (track_id, slug) DO UPDATE
           SET title              = EXCLUDED.title,
               description        = EXCLUDED.description,
               questions          = EXCLUDED.questions,
               time_limit_minutes = EXCLUDED.time_limit_minutes,
               attempts_allowed   = EXCLUDED.attempts_allowed,
               passing_score_pct  = EXCLUDED.passing_score_pct,
               is_published       = EXCLUDED.is_published,
               updated_at         = NOW()
         RETURNING id`,
        [trackId, slug, title, description || null, JSON.stringify(questions || []),
         timeLimitMinutes || null, attemptsAllowed ?? 3, passingScorePct ?? 70, isPublished ?? true]
    );
    return r.rows[0].id;
}

module.exports = { findById, findBySlug, listForTrack, upsert };
