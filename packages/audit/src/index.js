'use strict';
/**
 * @ress/audit — shared audit event shape + sink interface.
 *
 * Every RESS service (ELS, RTP, Portal) writes through `write()`; the
 * sink implementation is pluggable. P0 ships a console sink so
 * everything is observable in dev without any storage; P1 adds a
 * Postgres sink writing to `ress_portal.audit_events` (shared across
 * services so a single query answers "who touched X").
 *
 * Also carries the PermissionViolation logger that @ress/rbac's shadow
 * mode calls into (mirrors ancorh Phase 3.2).
 */

// ── Canonical event shape ──────────────────────────────────────────────
/**
 * @typedef {Object} AuditEvent
 * @property {string} service       Emitting service ('els' | 'rtp' | 'portal' | ...)
 * @property {string} action        Verb ('license.issued', 'user.role.granted', ...)
 * @property {string|null} actorId  Principal.sub of whoever caused this (null for system events)
 * @property {string|null} actorEmail
 * @property {string|null} targetType   Entity kind ('License' | 'Track' | 'User' | ...)
 * @property {string|null} targetId     Entity id
 * @property {object}   changes     { before?, after?, diff? } — free-form
 * @property {object}   context     { ip?, userAgent?, requestId?, ... }
 * @property {string}   timestamp   ISO
 */

// ── Sinks ──────────────────────────────────────────────────────────────
// A sink is `{ write(event): Promise<void> }`. Multiple sinks are fanned
// out; a failure in one does not stop the others.

const _sinks = [];

function addSink(sink) {
    if (!sink || typeof sink.write !== 'function') {
        throw new Error('@ress/audit: sink must have a .write(event) function');
    }
    _sinks.push(sink);
}

function _clearSinksForTests() {
    _sinks.length = 0;
}

// Console sink — the default in P0 so nothing is silently dropped.
const consoleSink = {
    write(event) {
        // JSON on one line so log aggregators pick it up cleanly.
        process.stdout.write(JSON.stringify({ audit: event }) + '\n');
        return Promise.resolve();
    },
};

// ── Main write path ────────────────────────────────────────────────────
async function write(event) {
    const enriched = {
        ...event,
        timestamp: event.timestamp || new Date().toISOString(),
    };
    const sinks = _sinks.length ? _sinks : [consoleSink];
    await Promise.all(sinks.map(async (sink) => {
        try { await sink.write(enriched); }
        catch (err) { process.stderr.write(`[@ress/audit] sink error: ${err.message}\n`); }
    }));
    return enriched;
}

// ── Permission violation — special-cased so @ress/rbac shadow mode has
//    a stable target without a circular dep. ─────────────────────────────
async function writePermissionViolation({ principal, module, action, service, context }) {
    return write({
        service,
        action: 'permission.denied',
        actorId:    principal?.sub || null,
        actorEmail: principal?.email || null,
        targetType: 'Permission',
        targetId:   `${module}:${action}`,
        changes:    { roles: principal?.roles || [] },
        context:    context || {},
    });
}

const pgSink = require('./pgSink');

module.exports = { write, writePermissionViolation, addSink, consoleSink, pgSink, _clearSinksForTests };
