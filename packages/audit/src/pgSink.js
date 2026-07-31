'use strict';
/**
 * Postgres audit sink — factory. The pg pool is INJECTED by the caller,
 * so this package doesn't take a hard dep on `pg` (Portal + RTP already
 * have it; ELS is Mongo-native and stays on the console sink).
 *
 *   const audit = require('@ress/audit');
 *   const db    = require('./db');   // your service's pg pool
 *   audit.addSink(audit.pgSink(db));  // now write() lands in audit_events too
 *
 * The target table (ress_portal.audit_events) is created by the P2.2
 * migration in portal/src/db/migrations/002_audit_events.sql — every
 * service that opts in must have a pool reaching that DB.
 */

/**
 * Create a Postgres audit sink.
 * @param {object} db  A pg pool exposing `.query(sql, params)`
 * @param {object} [opts]
 * @param {string} [opts.tableName='audit_events'] Overridable for tests / migrations in flight
 * @returns {{write: (event) => Promise<void>}}
 */
function pgSink(db, opts = {}) {
    if (!db || typeof db.query !== 'function') {
        throw new Error('@ress/audit/pgSink: db must expose .query(sql, params)');
    }
    const table = opts.tableName || 'audit_events';

    return {
        async write(event) {
            // actor_id must be a real UUID or NULL — bail on garbage rather
            // than crash the whole transaction. Every other field is TEXT/JSONB
            // and tolerant of missing values.
            const actorId = _validUuidOrNull(event.actorId);
            await db.query(
                `INSERT INTO ${table}
                   (service, action, actor_id, actor_email, target_type, target_id, changes, context, created_at)
                 VALUES ($1, $2, $3, $4, $5, $6, $7, $8, COALESCE($9::timestamptz, NOW()))`,
                [
                    event.service || 'unknown',
                    event.action,
                    actorId,
                    event.actorEmail || null,
                    event.targetType || null,
                    event.targetId ? String(event.targetId) : null,
                    JSON.stringify(event.changes || {}),
                    JSON.stringify(event.context || {}),
                    event.timestamp || null,
                ]
            );
        },
    };
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
function _validUuidOrNull(v) {
    return v && typeof v === 'string' && UUID_RE.test(v) ? v : null;
}

module.exports = pgSink;
