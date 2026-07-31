'use strict';
const db = require('../db');

async function startAttempt({ examId, userId, userEmail }) {
    const r = await db.query(
        `INSERT INTO attempts (exam_id, user_id, user_email)
         VALUES ($1, $2, $3)
         RETURNING id, started_at`,
        [examId, userId, userEmail]
    );
    return r.rows[0];
}

async function findById(id) {
    const r = await db.query('SELECT * FROM attempts WHERE id = $1', [id]);
    return _row(r.rows[0]);
}

async function submitGrading(attemptId, { answers, perQuestion, totalPoints, earnedPoints, scorePct, passed, needsManual }) {
    const r = await db.query(
        `UPDATE attempts
         SET submitted_at  = NOW(),
             answers       = $2,
             per_question  = $3,
             total_points  = $4,
             earned_points = $5,
             score_pct     = $6,
             passed        = $7,
             needs_manual  = $8
         WHERE id = $1
         RETURNING *`,
        [attemptId, JSON.stringify(answers || {}), JSON.stringify(perQuestion || {}),
         totalPoints, earnedPoints, scorePct, passed, needsManual]
    );
    return _row(r.rows[0]);
}

async function countForUser(examId, userId) {
    const r = await db.query(
        'SELECT COUNT(*)::int AS n FROM attempts WHERE exam_id = $1 AND user_id = $2 AND submitted_at IS NOT NULL',
        [examId, userId]
    );
    return r.rows[0].n;
}

async function bestScoreForUser(examId, userId) {
    const r = await db.query(
        `SELECT score_pct, passed FROM attempts
         WHERE exam_id = $1 AND user_id = $2 AND submitted_at IS NOT NULL
         ORDER BY score_pct DESC NULLS LAST
         LIMIT 1`,
        [examId, userId]
    );
    return r.rows[0] || null;
}

function _row(r) {
    if (!r) return null;
    return {
        id:            r.id,
        examId:        r.exam_id,
        userId:        r.user_id,
        userEmail:     r.user_email,
        startedAt:     r.started_at,
        submittedAt:   r.submitted_at,
        answers:       r.answers,
        perQuestion:   r.per_question,
        totalPoints:   r.total_points,
        earnedPoints:  r.earned_points,
        scorePct:      r.score_pct,
        passed:        r.passed,
        needsManual:   r.needs_manual,
    };
}

module.exports = { startAttempt, findById, submitGrading, countForUser, bestScoreForUser };
