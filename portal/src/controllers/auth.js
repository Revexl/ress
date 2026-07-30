'use strict';
/**
 * Portal auth controller — the RESS identity issuance endpoint.
 *
 * POST /auth/login
 *   Verifies email + password against portal_users, mints a RESS JWT
 *   via @ress/auth.signPrincipal, records the login, returns the token
 *   and the sanitized user profile.
 *
 * POST /auth/me
 *   Returns the caller's Principal after @ress/auth.requireAuth has
 *   validated the bearer.
 *
 * The Portal is the ONLY service that signs RESS tokens. Every other
 * service verifies. See packages/auth/README.md.
 */

const { signPrincipal, verifyToken } = require('@ress/auth');
const audit = require('@ress/audit');
const PortalUser = require('../models/PortalUser');

async function login(req, res) {
    try {
        const { email, password } = req.body || {};
        if (!email || !password) {
            return res.status(400).json({ error: 'email and password are required' });
        }

        const verify = await PortalUser.verifyPassword(email, password);
        if (!verify.ok) {
            // Uniform error message so an attacker can't enumerate emails.
            await audit.write({
                service: 'portal',
                action: 'auth.login.failed',
                actorEmail: PortalUser._normalizeEmail(email),
                targetType: 'PortalUser',
                changes: { reason: verify.reason },
                context: { ip: req.ip, userAgent: req.headers['user-agent'] },
            });
            return res.status(401).json({ error: 'Invalid credentials.' });
        }

        const user = await PortalUser.findById(verify.userId);
        if (!user) return res.status(401).json({ error: 'Invalid credentials.' });

        // Force the change-password screen if flagged. The frontend
        // reads mustChangePassword out of the response and routes accordingly.
        // (Token is still issued so the change-password call itself can
        //  authenticate — we gate other endpoints with a middleware in P4.)
        const token = signPrincipal({
            sub:      user.id,
            email:    user.email,
            roles:    user.roles,
            products: user.productAccess.map(p => p.product),
            clientId: user.clientId,
            partnerId: user.partnerId,
        });

        await PortalUser.markLogin(user.id, req.ip);

        await audit.write({
            service: 'portal',
            action: 'auth.login',
            actorId: user.id,
            actorEmail: user.email,
            targetType: 'PortalUser',
            targetId: user.id,
            changes: {},
            context: { ip: req.ip, userAgent: req.headers['user-agent'] },
        });

        return res.json({
            token,
            user: {
                id:                 user.id,
                email:              user.email,
                displayName:        user.displayName,
                roles:              user.roles,
                productAccess:      user.productAccess,
                mustChangePassword: user.mustChangePassword,
            },
        });
    } catch (err) {
        req.log?.error?.(`login error: ${err.message}`);
        return res.status(500).json({ error: 'Internal server error.' });
    }
}

async function me(req, res) {
    // @ress/auth.requireAuth put the Principal on req.principal already.
    // Re-hydrate from DB so a role change since token issue is reflected.
    const user = await PortalUser.findById(req.principal.sub);
    if (!user || !user.isActive) return res.status(401).json({ error: 'User no longer valid.' });
    return res.json({
        user: {
            id: user.id,
            email: user.email,
            displayName: user.displayName,
            roles: user.roles,
            productAccess: user.productAccess,
        },
    });
}

module.exports = { login, me };
