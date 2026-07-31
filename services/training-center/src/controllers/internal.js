'use strict';
/**
 * Internal (service-to-service) endpoints. Not part of the public API —
 * gated on a shared secret in the X-Ress-Event-Secret header, NOT a
 * user JWT. If EVENT_WEBHOOK_SECRET is unset, the endpoint refuses.
 *
 * This is the cross-process leg of the @ress/events bus (P4.3). When
 * ELS publishes license.issued, its bus.addHttpSubscriber POSTs the
 * event here; we dispatch to the entitlement bridge.
 */

const bridge = require('../services/entitlementBridge');
const logger = require('../services/logger');

async function receiveEvent(req, res) {
    const providedSecret = req.headers['x-ress-event-secret'];
    const expected = process.env.EVENT_WEBHOOK_SECRET;
    if (!expected) {
        logger.error('[internal] EVENT_WEBHOOK_SECRET is not set — refusing all inbound events');
        return res.status(503).json({ error: 'Webhook secret not configured on this service.' });
    }
    if (providedSecret !== expected) {
        // Deliberately vague — don't tell probers which of the two failed.
        return res.status(401).json({ error: 'Unauthorized.' });
    }

    const event = req.body;
    if (!event || !event.name) {
        return res.status(400).json({ error: 'Event body missing `name`.' });
    }

    // ACK fast, work in the background — the sender shouldn't wait on
    // downstream work. Any error inside dispatch surfaces in RTP logs.
    setImmediate(() => {
        bridge.dispatch(event).catch(err => {
            logger.error(`[internal] dispatch failed for ${event.name}: ${err.message}`);
        });
    });

    return res.status(202).json({ accepted: true, event: event.name });
}

module.exports = { receiveEvent };
