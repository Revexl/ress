/**
 * auth.js — JWT verification + role-based gate factories.
 *
 * Dual-token support (P1 refactor):
 *   Tries the RESS-issued JWT first (via @ress/auth). If that fails,
 *   falls back to the legacy ELS-issued JWT (LICENSE_SERVER_SECRET,
 *   the format ELS shipped before Portal existed). Existing admins
 *   stay signed in on the day Portal (P2) lands; a full flip happens
 *   later when they cycle through Portal login.
 *
 * Every accepted token still hydrates the fresh User from Mongo so
 * role changes / isActive flips / passwordChangedAt / mustChangePassword
 * take effect immediately — the DB is the source of truth, not the JWT.
 *
 * Public API (unchanged shape so existing routes keep working):
 *   authenticate / authenticateAdmin — the main gate
 *   requireRole(role)                 — exactly one role required
 *   requireAnyRole([r1, r2…])         — any role in the list passes
 *   generateAdminToken(user)          — legacy ELS token (ELS still issues these
 *                                        until Portal is authoritative)
 */

const jwt = require('jsonwebtoken');
const logger = require('../services/logger');
const User = require('../models/User');
const { verifyToken: verifyRessToken } = require('@ress/auth');

const getLegacySecret = () => process.env.LICENSE_SERVER_SECRET || 'default-dev-secret';
const TOKEN_TTL = '8h';

/**
 * Try RESS-issued token first, then legacy ELS token. Returns the decoded
 * JWT payload from whichever verifier succeeded, plus a `_source` marker
 * useful for audit ('ress' | 'legacy'). Throws the LAST verification
 * error if both fail.
 */
function _verifyEitherToken(token) {
    try {
        const decoded = verifyRessToken(token);
        return { ...decoded, _source: 'ress' };
    } catch (ressErr) {
        try {
            const decoded = jwt.verify(token, getLegacySecret(), { algorithms: ['HS256'] });
            return { ...decoded, _source: 'legacy' };
        } catch (legacyErr) {
            // Prefer the legacy error message when the token clearly wasn't
            // RESS-shaped (missing iss/aud) — it's the more actionable one.
            throw legacyErr;
        }
    }
}

/**
 * Resolve a decoded token payload to the Mongo User _id.
 *   Legacy tokens carry `userId` directly.
 *   RESS tokens carry `sub` — Portal is expected to set sub = String(User._id)
 *   when it federates the ELS user directory (P2).
 */
function _resolveUserId(decoded) {
    return decoded.userId || decoded.sub || null;
}

async function authenticate(req, res, next) {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
        return res.status(401).json({ error: 'Authentication required. Provide a Bearer token.' });
    }

    const token = authHeader.split(' ')[1];
    let decoded;
    try {
        decoded = _verifyEitherToken(token);
    } catch (err) {
        logger.warn(`Auth failed: ${err.message}`);
        return res.status(401).json({ error: 'Invalid or expired token.' });
    }

    const userId = _resolveUserId(decoded);
    if (!userId) {
        // Legacy tokens issued before the user-table migration lacked userId,
        // and RESS tokens without sub are malformed — either way, force login.
        return res.status(401).json({ error: 'Token format outdated. Please sign in again.' });
    }

    // Always load the fresh user — role changes and isActive flips must
    // take effect immediately, not at token expiry.
    const user = await User.findById(userId);
    if (!user) {
        return res.status(401).json({ error: 'User no longer exists.' });
    }
    if (!user.isActive) {
        return res.status(403).json({ error: 'Account is disabled.' });
    }
    // JWT issued before the user's most recent password change → reject.
    const iatSec = decoded.iat || 0;
    const pwChangedSec = Math.floor(new Date(user.passwordChangedAt || 0).getTime() / 1000);
    if (iatSec && pwChangedSec && iatSec < pwChangedSec) {
        return res.status(401).json({ error: 'Session invalidated by password change. Please sign in again.' });
    }

    // If the user must change password, they may only access the
    // change-password endpoint. Block everything else with a clear signal
    // the frontend can detect (status 428 + flag).
    if (user.mustChangePassword) {
        const isChangePwd = req.path === '/auth/change-password' || req.originalUrl.endsWith('/auth/change-password');
        if (!isChangePwd) {
            return res.status(428).json({
                error: 'Password change required before continuing.',
                mustChangePassword: true,
            });
        }
    }

    req.user = user;
    // Back-compat with code that read req.admin
    req.admin = { userId: user._id, username: user.username, role: user.role };
    // Which issuer accepted the token — useful for audit + telemetry during
    // the migration window while both formats coexist.
    req.tokenSource = decoded._source;
    next();
}

// Back-compat alias — existing routes still use authenticateAdmin
const authenticateAdmin = authenticate;

function requireRole(role) {
    return (req, res, next) => {
        if (!req.user) return res.status(401).json({ error: 'Not authenticated.' });
        if (req.user.role !== role) {
            return res.status(403).json({ error: `Requires '${role}' role.`, requiredRole: role, yourRole: req.user.role });
        }
        next();
    };
}

function requireAnyRole(roles) {
    const list = Array.isArray(roles) ? roles : [roles];
    return (req, res, next) => {
        if (!req.user) return res.status(401).json({ error: 'Not authenticated.' });
        if (!list.includes(req.user.role)) {
            return res.status(403).json({ error: `Requires one of: ${list.join(', ')}.`, requiredRoles: list, yourRole: req.user.role });
        }
        next();
    };
}

function generateAdminToken(user) {
    // ELS continues to issue legacy tokens for its own /auth/login flow
    // through P1. Portal (P2) will be the RESS-token issuer; both are
    // accepted by authenticate() above.
    const payload = (user && user._id)
        ? { userId: String(user._id), username: user.username, role: user.role }
        : { userId: null, username: String(user), role: 'admin' };
    return jwt.sign(payload, getLegacySecret(), { algorithm: 'HS256', expiresIn: TOKEN_TTL });
}

module.exports = {
    authenticate,
    authenticateAdmin,
    requireRole,
    requireAnyRole,
    generateAdminToken,
};
