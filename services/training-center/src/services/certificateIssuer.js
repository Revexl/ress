'use strict';
/**
 * Certificate issuance — the one entry point.
 *
 * issue({ userId, userEmail, userDisplayName, trackId, achievedScorePct })
 *   1. Verifies the track exists.
 *   2. Generates a URL-safe credential_id (RXL-XXXX-XXXX).
 *   3. Renders the PDF via services/certificatePdf.
 *   4. Inserts the certificates row (unique-per-active constraint from
 *      migration 005 prevents accidental double-issuance).
 *   5. Audits the issuance.
 *
 * Idempotency: if an active cert already exists for (user, track), we
 * return it instead of inserting again. Deliberate re-issuance goes
 * through revoke() first.
 */

const crypto = require('crypto');
const db = require('../db');
const audit = require('@ress/audit');
const logger = require('../services/logger');
const { generatePdf } = require('./certificatePdf');

const CRED_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';   // no confusable chars

function _generateCredentialId() {
    const g = (n) => Array.from(crypto.randomBytes(n))
        .map(b => CRED_ALPHABET[b % CRED_ALPHABET.length]).join('');
    return `RXL-${g(4)}-${g(4)}`;
}

function _sign(payload) {
    const secret = process.env.CERTIFICATE_SIGNING_SECRET || 'dev-only-not-a-secret';
    return crypto.createHmac('sha256', secret)
        .update(JSON.stringify(payload)).digest('hex');
}

async function issue({ userId, userEmail, userDisplayName, trackId, achievedScorePct }) {
    const trackR = await db.query(
        'SELECT id, slug, title, product_key, passing_score_pct FROM tracks WHERE id = $1',
        [trackId]
    );
    const track = trackR.rows[0];
    if (!track) throw new Error(`Track ${trackId} not found`);

    // Return existing active cert instead of issuing a duplicate.
    const existingR = await db.query(
        `SELECT * FROM certificates
         WHERE user_id = $1 AND track_id = $2 AND revoked_at IS NULL`,
        [userId, trackId]
    );
    if (existingR.rows[0]) {
        logger.info(`[certificate] already issued: ${existingR.rows[0].credential_id}`);
        return _row(existingR.rows[0]);
    }

    const credentialId = _generateCredentialId();
    const issuedAt = new Date();
    const verifyUrl = `${process.env.RTP_PUBLIC_URL || 'http://localhost:5002'}/api/verify/${credentialId}`;

    const pdfPath = await generatePdf({
        credentialId,
        userDisplayName, userEmail,
        trackTitle:  track.title,
        productKey:  track.product_key,
        achievedScorePct,
        issuedAt,
        verifyUrl,
    });

    const signature = _sign({
        credentialId, userId, userEmail, trackId,
        issuedAt: issuedAt.toISOString(),
    });

    const insertR = await db.query(
        `INSERT INTO certificates
           (credential_id, user_id, user_email, user_display_name,
            track_id, track_slug, track_title, product_key,
            passing_score_pct, achieved_score_pct,
            issued_at, pdf_path, signature)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13)
         RETURNING *`,
        [credentialId, userId, userEmail, userDisplayName || null,
         trackId, track.slug, track.title, track.product_key,
         track.passing_score_pct, achievedScorePct ?? null,
         issuedAt, pdfPath, signature]
    );

    await audit.write({
        service:   'rtp',
        action:    'certificate.issued',
        actorId:   userId,
        actorEmail: userEmail,
        targetType: 'Certificate',
        targetId:   insertR.rows[0].id,
        changes:    { credentialId, trackSlug: track.slug, achievedScorePct },
        context:    {},
    });

    return _row(insertR.rows[0]);
}

async function revoke({ credentialId, reason }) {
    const r = await db.query(
        `UPDATE certificates
         SET revoked_at = NOW(), revoke_reason = $2
         WHERE credential_id = $1 AND revoked_at IS NULL
         RETURNING *`,
        [credentialId, reason || null]
    );
    if (!r.rows[0]) return null;
    await audit.write({
        service:   'rtp',
        action:    'certificate.revoked',
        actorId:   null,
        actorEmail: null,
        targetType: 'Certificate',
        targetId:   r.rows[0].id,
        changes:    { reason },
        context:    {},
    });
    return _row(r.rows[0]);
}

async function findByCredentialId(credentialId) {
    const r = await db.query(
        'SELECT * FROM certificates WHERE credential_id = $1',
        [credentialId]
    );
    return _row(r.rows[0]);
}

async function listForUser(userId) {
    const r = await db.query(
        `SELECT * FROM certificates
         WHERE user_id = $1 AND revoked_at IS NULL
         ORDER BY issued_at DESC`,
        [userId]
    );
    return r.rows.map(_row);
}

function _row(r) {
    if (!r) return null;
    return {
        id:                r.id,
        credentialId:      r.credential_id,
        userId:            r.user_id,
        userEmail:         r.user_email,
        userDisplayName:   r.user_display_name,
        trackId:           r.track_id,
        trackSlug:         r.track_slug,
        trackTitle:        r.track_title,
        productKey:        r.product_key,
        passingScorePct:   r.passing_score_pct,
        achievedScorePct:  r.achieved_score_pct,
        issuedAt:          r.issued_at,
        expiresAt:         r.expires_at,
        pdfPath:           r.pdf_path,
        revokedAt:         r.revoked_at,
        revokeReason:      r.revoke_reason,
    };
}

module.exports = { issue, revoke, findByCredentialId, listForUser };
