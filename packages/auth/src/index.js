'use strict';
/**
 * @ress/auth — RESS identity kernel.
 *
 * The Portal is the identity source of truth. ELS, RTP, MarketForge, and
 * Content Suite all trust JWTs signed here. This module owns the token
 * shape, sign/verify helpers, and the Principal object every service
 * builds its authorization on top of.
 *
 * Dev uses HS256 (shared secret via RESS_JWT_SECRET). Prod flips to
 * asymmetric keys (RS256/ES256) — same public API, swap the key material
 * in a config bootstrap. The Principal shape does not change.
 */
const jwt = require('jsonwebtoken');

const DEFAULT_TTL_SECONDS = 3600;

/**
 * Principal — the normalized identity object every service passes around.
 * Populated from a verified JWT. Never construct one directly except in
 * tests.
 *
 * @typedef {Object} Principal
 * @property {string}   sub          User id (RESS-scoped)
 * @property {string}   email
 * @property {string[]} roles        Role names granted at the RESS level
 * @property {string[]} products     Product keys this principal can touch
 * @property {string|null} partnerId Set iff the principal belongs to a Partner org
 * @property {string|null} clientId  Set iff the principal belongs to a paying customer (ELS Client)
 * @property {string}   iss
 * @property {string}   aud
 * @property {number}   exp          Unix seconds
 */

function _config() {
    return {
        secret:   process.env.RESS_JWT_SECRET   || 'dev-only-not-a-secret',
        issuer:   process.env.RESS_JWT_ISSUER   || 'ress',
        audience: process.env.RESS_JWT_AUDIENCE || 'ress-services',
        ttl:      Number(process.env.RESS_JWT_TTL_SECONDS) || DEFAULT_TTL_SECONDS,
    };
}

/**
 * Sign a Principal into a JWT. Only the Portal should call this — every
 * other service is a verifier, not an issuer.
 */
function signPrincipal(claims, opts = {}) {
    const cfg = _config();
    const payload = {
        sub:       claims.sub,
        email:     claims.email,
        roles:     claims.roles     || [],
        products:  claims.products  || [],
        partnerId: claims.partnerId || null,
        clientId:  claims.clientId  || null,
    };
    return jwt.sign(payload, cfg.secret, {
        issuer:    cfg.issuer,
        audience:  cfg.audience,
        expiresIn: opts.ttl || cfg.ttl,
        algorithm: 'HS256',
    });
}

/**
 * Verify a bearer token and return a Principal. Throws on any failure
 * (expired, wrong issuer/audience, bad signature). Callers wrap with a
 * 401 responder.
 */
function verifyToken(token) {
    const cfg = _config();
    const decoded = jwt.verify(token, cfg.secret, {
        issuer:    cfg.issuer,
        audience:  cfg.audience,
        algorithms: ['HS256'],
    });
    return decoded;
}

/**
 * Express middleware factory. Rejects unauthenticated requests with 401
 * and puts the Principal on req.principal. Accepts either the
 * `Authorization: Bearer <jwt>` header or `?token=<jwt>` query param
 * (the latter is needed for `<img>` tags — see the /uploads auth pattern
 * in ancorh/platform/backend/server.js).
 */
function requireAuth(req, res, next) {
    try {
        const header = req.headers['authorization'];
        const bearer = header && header.startsWith('Bearer ') ? header.slice(7) : null;
        const token  = bearer || req.query?.token;
        if (!token) return res.status(401).json({ error: 'authentication required' });
        req.principal = verifyToken(token);
        return next();
    } catch (err) {
        return res.status(401).json({ error: 'invalid or expired token' });
    }
}

module.exports = { signPrincipal, verifyToken, requireAuth };
