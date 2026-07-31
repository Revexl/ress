'use strict';
/**
 * Entitlement bridge — the RTP side of the ELS→RTP webhook flow.
 *
 * When ELS issues a license and POSTs to us, this handler:
 *   1. Looks up the Track slugs the (product, tier) unlocks via
 *      @ress/entitlements' TIER_TO_TRACKS mapping.
 *   2. Resolves each slug to a track row in RTP's `tracks` table.
 *   3. Auto-enrolls every user listed on the license into every unlocked
 *      track, marking source='license' and source_ref=<licenseId> so
 *      later revocation or audit can trace enrollment provenance.
 *
 * License.users on the ELS side today is not an explicit list — ELS
 * doesn't own the customer's user directory. In this bridge we accept
 * an optional `users: [{ id, email }]` array on the event payload.
 * When the payload omits it, we log a warning and no-op — a follow-up
 * P4.4 seed script populates users on demo licenses so this flow is
 * demonstrable end-to-end.
 *
 * Revocation: LICENSE_REVOKED marks every enrollment for that license
 * ref as `withdrawn`. Progress rows are kept — a re-issued license
 * shouldn't wipe the learner's history.
 */

const db = require('../db');
const entitlements = require('@ress/entitlements');
const audit = require('@ress/audit');
const logger = require('./logger');

async function onLicenseIssued(event) {
    const payload = event.payload || {};
    const { licenseId, product, tier, users } = payload;

    if (!licenseId || !product) {
        logger.warn(`[entitlement] license.issued missing licenseId/product — skipping`);
        return;
    }

    const trackSlugs = entitlements.tierToTracks(product, tier);
    if (trackSlugs.length === 0) {
        logger.info(`[entitlement] no tracks configured for ${product}:${tier} — no enrollments to make`);
        return;
    }

    // Resolve slugs → track rows. Missing tracks are logged (drift with
    // the entitlements mapping) but don't block the ones that DO resolve.
    const trackRows = await db.query(
        `SELECT id, slug FROM tracks WHERE product_key = $1 AND slug = ANY($2::text[])`,
        [product, trackSlugs]
    );
    const foundSlugs = new Set(trackRows.rows.map(r => r.slug));
    const missing = trackSlugs.filter(s => !foundSlugs.has(s));
    if (missing.length) {
        logger.warn(`[entitlement] track slug(s) not found in RTP: ${missing.join(', ')} — check @ress/entitlements matches importer output`);
    }

    if (!Array.isArray(users) || users.length === 0) {
        logger.warn(`[entitlement] license ${licenseId} has no users[] on the event payload — nothing to enroll (this is expected until a real customer-user directory ships)`);
        return;
    }

    let enrolledCount = 0;
    for (const user of users) {
        if (!user?.id || !user?.email) continue;
        for (const track of trackRows.rows) {
            try {
                await db.query(`
                    INSERT INTO enrollments (user_id, user_email, track_id, source, source_ref)
                    VALUES ($1, $2, $3, 'license', $4)
                    ON CONFLICT (user_id, track_id) DO UPDATE
                      SET status       = 'active',
                          source       = 'license',
                          source_ref   = EXCLUDED.source_ref,
                          enrolled_at  = COALESCE(enrollments.enrolled_at, NOW()),
                          withdrawn_at = NULL
                `, [user.id, user.email, track.id, licenseId]);
                enrolledCount++;
            } catch (err) {
                logger.error(`[entitlement] enroll failed for ${user.email} → ${track.slug}: ${err.message}`);
            }
        }
    }

    logger.info(`[entitlement] license ${licenseId} → enrolled ${enrolledCount} (user × track) pair(s) across ${trackRows.rows.length} track(s)`);

    // Audit the fan-out — makes the provenance viewer (P4.5) meaningful.
    await audit.write({
        service:    'rtp',
        action:     'entitlement.enroll.from-license',
        actorId:    null,   // system event, not a user action
        actorEmail: null,
        targetType: 'License',
        targetId:   licenseId,
        changes:    { product, tier, trackSlugs: [...foundSlugs], userCount: users.length, enrolledPairs: enrolledCount },
        context:    { source: event.source, eventId: event.id },
    });
}

async function onLicenseRevoked(event) {
    const payload = event.payload || {};
    const { licenseId } = payload;
    if (!licenseId) return;

    const r = await db.query(`
        UPDATE enrollments
        SET status = 'withdrawn', withdrawn_at = NOW()
        WHERE source = 'license' AND source_ref = $1 AND status = 'active'
        RETURNING id
    `, [licenseId]);

    logger.info(`[entitlement] license ${licenseId} revoked → ${r.rowCount} enrollment(s) withdrawn`);

    await audit.write({
        service:    'rtp',
        action:     'entitlement.withdraw.from-license',
        actorId:    null,
        actorEmail: null,
        targetType: 'License',
        targetId:   licenseId,
        changes:    { withdrawnCount: r.rowCount },
        context:    { source: event.source, eventId: event.id },
    });
}

const HANDLERS = {
    'license.issued':   onLicenseIssued,
    'license.revoked':  onLicenseRevoked,
    'license.modified': onLicenseIssued,   // treat as re-issue; upsert semantics handle it
};

async function dispatch(event) {
    const handler = HANDLERS[event.name];
    if (!handler) {
        logger.warn(`[entitlement] no handler for event '${event.name}'`);
        return;
    }
    await handler(event);
}

module.exports = { dispatch, onLicenseIssued, onLicenseRevoked };
