'use strict';
const fs = require('fs');
const issuer = require('../services/certificateIssuer');

/**
 * GET /api/certificates/mine — the caller's certificates.
 */
async function listMine(req, res) {
    try {
        const certs = await issuer.listForUser(req.principal.sub);
        return res.json({ certificates: certs });
    } catch (err) {
        return res.status(500).json({ error: err.message });
    }
}

/**
 * GET /api/certificates/:id/pdf — stream the PDF. Auth-gated (the public
 * verifier is a SEPARATE endpoint that returns JSON, not the PDF).
 */
async function getPdf(req, res) {
    try {
        // Look up by credential_id OR internal id — the frontend can use either.
        const cert = /^RXL-/i.test(req.params.id)
            ? await issuer.findByCredentialId(req.params.id.toUpperCase())
            : await _findByPk(req.params.id);
        if (!cert || !cert.pdfPath) return res.status(404).json({ error: 'Certificate not found.' });

        // Owner or admin only.
        const roles = req.principal?.roles || [];
        if (cert.userId !== req.principal?.sub && !roles.includes('admin')) {
            return res.status(403).json({ error: 'Not yours.' });
        }
        if (!fs.existsSync(cert.pdfPath)) return res.status(410).json({ error: 'PDF missing on server.' });
        res.setHeader('Content-Type', 'application/pdf');
        res.setHeader('Content-Disposition', `inline; filename="${cert.credentialId}.pdf"`);
        return fs.createReadStream(cert.pdfPath).pipe(res);
    } catch (err) {
        return res.status(500).json({ error: err.message });
    }
}

/**
 * GET /api/verify/:credentialId — PUBLIC. No auth. Anyone can verify a
 * credential is valid and see the redacted profile: name, track, issue
 * date, whether it's revoked. No email or internal ids leak.
 */
async function verify(req, res) {
    try {
        const credentialId = String(req.params.credentialId || '').trim().toUpperCase();
        const cert = await issuer.findByCredentialId(credentialId);
        if (!cert) return res.status(404).json({ ok: false, reason: 'not_found' });
        if (cert.revokedAt) {
            return res.json({
                ok: false, reason: 'revoked',
                credentialId,
                revokedAt: cert.revokedAt,
                revokeReason: cert.revokeReason,
            });
        }
        if (cert.expiresAt && new Date(cert.expiresAt) < new Date()) {
            return res.json({
                ok: false, reason: 'expired',
                credentialId,
                expiresAt: cert.expiresAt,
            });
        }
        return res.json({
            ok: true,
            credentialId,
            name:         cert.userDisplayName || cert.userEmail.split('@')[0],
            track:        cert.trackTitle,
            product:      cert.productKey,
            issuedAt:     cert.issuedAt,
            expiresAt:    cert.expiresAt,
            achievedScore: cert.achievedScorePct,
        });
    } catch (err) {
        return res.status(500).json({ ok: false, reason: 'server_error' });
    }
}

async function _findByPk(id) {
    const db = require('../db');
    const r = await db.query('SELECT * FROM certificates WHERE id = $1', [id]);
    if (!r.rows[0]) return null;
    return {
        id:                r.rows[0].id,
        credentialId:      r.rows[0].credential_id,
        userId:            r.rows[0].user_id,
        pdfPath:           r.rows[0].pdf_path,
    };
}

module.exports = { listMine, getPdf, verify };
