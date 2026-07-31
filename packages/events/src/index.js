'use strict';
/**
 * @ress/events — cross-service event bus.
 *
 * P0 ships an in-process EventEmitter driver so services can publish +
 * subscribe today without any infrastructure. The Bus interface is
 * deliberately narrow so a Kafka / RabbitMQ / SNS+SQS driver can slot
 * in later without touching callers — same seam MarketForge uses for
 * its jobs queue (locked decision #14).
 *
 * Event names use dotted notation: `license.issued`, `partner.added`,
 * `publication.published`, `training.completed`.
 *
 * Every event carries `{ id, name, timestamp, source, payload }`;
 * payload shape is per-event and documented alongside the emitter.
 */

const { EventEmitter } = require('events');
const crypto = require('crypto');

// ── The interface every driver implements ──────────────────────────────
// (Interface docs; no formal contract file since we're CJS.)
//   publish(name, payload, meta?) -> Promise<Event>
//   subscribe(pattern, handler)   -> () => void  (returns unsubscribe fn)
//   close()                       -> Promise<void>

function _makeEvent(name, payload, meta) {
    return {
        id:        crypto.randomBytes(8).toString('hex'),
        name,
        timestamp: new Date().toISOString(),
        source:    meta?.source || 'unknown',
        payload,
    };
}

// ── In-process driver (P0 default) ─────────────────────────────────────
function createInProcessBus() {
    const emitter = new EventEmitter();
    emitter.setMaxListeners(100);
    // HTTP subscribers — services in other processes that want a copy of
    // named events POSTed to them. Each entry: { url, secret, events }.
    // Fired at publish() alongside in-process listeners so both fan-outs
    // stay in one call site.
    const httpSubscribers = [];

    async function publish(name, payload, meta = {}) {
        const event = _makeEvent(name, payload, meta);
        // In-process fanout (setImmediate so publishers aren't blocked)
        setImmediate(() => emitter.emit(name, event));
        // HTTP fanout — best-effort. A subscriber being down MUST NOT block
        // the publisher. Prod driver (Kafka/SNS) replaces this with a
        // broker-side queue that handles retries.
        for (const sub of httpSubscribers) {
            if (sub.events && !sub.events.includes(name)) continue;
            setImmediate(async () => {
                try {
                    await _postToWebhook(sub, event);
                } catch (err) {
                    process.stderr.write(`[@ress/events] webhook ${sub.url} failed: ${err.message}\n`);
                }
            });
        }
        return event;
    }

    function addHttpSubscriber({ url, secret, events }) {
        if (!url) throw new Error('addHttpSubscriber: url required');
        httpSubscribers.push({ url, secret: secret || null, events: events || null });
    }

    function subscribe(pattern, handler) {
        // Simple prefix wildcard: "license.*" matches "license.issued" etc.
        if (pattern.endsWith('.*')) {
            const prefix = pattern.slice(0, -2);
            const onAny  = (name, event) => {
                if (name.startsWith(prefix + '.')) handler(event);
            };
            const wrapped = (event) => onAny(event.name, event);
            // Node's EventEmitter doesn't have a wildcard listener natively;
            // emulate by listening on the base pattern's known suffixes as
            // handlers are added elsewhere. For P0 we support explicit names
            // only — services register one subscribe per event they care about.
            throw new Error('@ress/events: wildcard subscribe not supported in P0 driver; subscribe to explicit names');
        }
        emitter.on(pattern, handler);
        return () => emitter.off(pattern, handler);
    }

    async function close() {
        emitter.removeAllListeners();
        httpSubscribers.length = 0;
    }

    return { publish, subscribe, addHttpSubscriber, close, _driver: 'in-process' };
}

// Node 18+ has global fetch — no axios dep needed. Times out at 5s so a
// hung subscriber doesn't pile up outstanding requests.
async function _postToWebhook(sub, event) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 5_000);
    try {
        const headers = { 'Content-Type': 'application/json' };
        if (sub.secret) headers['X-Ress-Event-Secret'] = sub.secret;
        const res = await fetch(sub.url, {
            method: 'POST',
            headers,
            body: JSON.stringify(event),
            signal: ctrl.signal,
        });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
    } finally {
        clearTimeout(timer);
    }
}

// Module-level singleton — every service in the same process shares one bus.
// Prod (separate processes) will construct a driver that talks to Kafka/SNS
// and the singleton pattern still works (each process has its own client,
// they meet at the broker).
let _bus = null;
function getBus() {
    if (!_bus) _bus = createInProcessBus();
    return _bus;
}

// ── Canonical event name constants ─────────────────────────────────────
// Central list so a typo shows up as an undefined reference, not a
// silent no-op subscribe.
const EVENTS = Object.freeze({
    LICENSE_ISSUED:         'license.issued',
    LICENSE_MODIFIED:       'license.modified',
    LICENSE_REVOKED:        'license.revoked',
    PARTNER_ADDED:          'partner.added',
    PARTNER_UPDATED:        'partner.updated',
    PUBLICATION_PUBLISHED:  'publication.published',
    TRAINING_ENROLLED:      'training.enrolled',
    TRAINING_COMPLETED:     'training.completed',
    CERTIFICATE_ISSUED:     'certificate.issued',
});

module.exports = { getBus, createInProcessBus, EVENTS };
