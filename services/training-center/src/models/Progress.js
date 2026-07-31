'use strict';
/**
 * Progress + Enrollment queries. Both keyed on user_id (= Portal
 * PortalUser.id from Principal.sub). RTP does not own the user
 * directory — locked decision #5 says Portal is the identity source
 * of truth.
 */

const db = require('../db');

// ── Enrollments ───────────────────────────────────────────────────────

async function listEnrollmentsForUser(userId) {
    const r = await db.query(`
        SELECT e.*, t.title AS track_title, t.product_key
        FROM enrollments e
        JOIN tracks t ON t.id = e.track_id
        WHERE e.user_id = $1
        ORDER BY e.enrolled_at DESC
    `, [userId]);
    return r.rows.map(row => ({
        id:           row.id,
        trackId:      row.track_id,
        trackTitle:   row.track_title,
        productKey:   row.product_key,
        status:       row.status,
        source:       row.source,
        sourceRef:    row.source_ref,
        enrolledAt:   row.enrolled_at,
        completedAt:  row.completed_at,
    }));
}

async function isEnrolled(userId, trackId) {
    const r = await db.query(
        `SELECT 1 FROM enrollments WHERE user_id = $1 AND track_id = $2 AND status = 'active'`,
        [userId, trackId]
    );
    return r.rows.length > 0;
}

async function enroll({ userId, userEmail, trackId, source = 'manual', sourceRef = null, assignedBy = null }) {
    const r = await db.query(`
        INSERT INTO enrollments (user_id, user_email, track_id, source, source_ref, assigned_by)
        VALUES ($1, $2, $3, $4, $5, $6)
        ON CONFLICT (user_id, track_id) DO UPDATE
          SET status       = 'active',
              source       = EXCLUDED.source,
              source_ref   = EXCLUDED.source_ref,
              enrolled_at  = COALESCE(enrollments.enrolled_at, NOW()),
              withdrawn_at = NULL
        RETURNING *
    `, [userId, userEmail, trackId, source, sourceRef, assignedBy]);
    return r.rows[0];
}

async function withdraw({ userId, trackId }) {
    await db.query(
        `UPDATE enrollments
         SET status = 'withdrawn', withdrawn_at = NOW()
         WHERE user_id = $1 AND track_id = $2`,
        [userId, trackId]
    );
}

// ── Progress ──────────────────────────────────────────────────────────

async function getProgress(userId, lessonId) {
    const r = await db.query(
        `SELECT * FROM progress WHERE user_id = $1 AND lesson_id = $2`,
        [userId, lessonId]
    );
    const row = r.rows[0];
    if (!row) return null;
    return {
        status:       row.status,
        secondsSpent: row.seconds_spent,
        startedAt:    row.started_at,
        lastSeenAt:   row.last_seen_at,
        completedAt:  row.completed_at,
    };
}

async function listProgressForUser(userId, { trackId } = {}) {
    // Optional trackId filter for the track-detail view. Without it,
    // returns every lesson the user has touched anywhere.
    const params = [userId];
    let whereJoin = '';
    if (trackId) {
        params.push(trackId);
        whereJoin = 'JOIN modules m ON m.id = l.module_id AND m.track_id = $2';
    }
    const r = await db.query(`
        SELECT p.lesson_id, p.status, p.seconds_spent, p.completed_at
        FROM progress p
        JOIN lessons l ON l.id = p.lesson_id
        ${whereJoin}
        WHERE p.user_id = $1
    `, params);
    return r.rows.map(row => ({
        lessonId:     row.lesson_id,
        status:       row.status,
        secondsSpent: row.seconds_spent,
        completedAt:  row.completed_at,
    }));
}

/**
 * Upsert progress. Called on lesson view (status='in_progress') and on
 * explicit mark-done (status='completed'). Client sends deltaSeconds so
 * a long idle period doesn't inflate seconds_spent.
 */
async function recordProgress({ userId, lessonId, status = 'in_progress', deltaSeconds = 0 }) {
    const validStatus = ['in_progress', 'completed'].includes(status) ? status : 'in_progress';
    const r = await db.query(`
        INSERT INTO progress (user_id, lesson_id, status, seconds_spent, last_seen_at, completed_at)
        VALUES ($1, $2, $3, $4, NOW(), CASE WHEN $3 = 'completed' THEN NOW() ELSE NULL END)
        ON CONFLICT (user_id, lesson_id) DO UPDATE
          SET status        = CASE
                                WHEN progress.status = 'completed' THEN 'completed'
                                ELSE EXCLUDED.status
                              END,
              seconds_spent = progress.seconds_spent + $4,
              last_seen_at  = NOW(),
              completed_at  = COALESCE(progress.completed_at,
                                       CASE WHEN EXCLUDED.status = 'completed' THEN NOW() ELSE NULL END)
        RETURNING status, seconds_spent, completed_at
    `, [userId, lessonId, validStatus, Math.max(0, Number(deltaSeconds) || 0)]);
    return r.rows[0];
}

module.exports = {
    listEnrollmentsForUser, isEnrolled, enroll, withdraw,
    getProgress, listProgressForUser, recordProgress,
};
