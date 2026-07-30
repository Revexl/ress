'use strict';
/**
 * SSO handoff — when a signed-in Portal user clicks the "Licenses",
 * "Training", "Marketing", or "Content" tile, we mint a short-lived
 * scoped JWT bound to the target product's audience and hand off.
 *
 * GET /sso/handoff/:product
 *   Verifies req.principal has access to `:product`, mints a token
 *   with a 5-minute TTL, redirects to the product URL with the token
 *   in a `#token=…` fragment (fragments never hit our server logs).
 *
 * The downstream product (ELS today, MarketForge + Content Suite once
 * P7 lands) picks up the token, exchanges it for its own session, and
 * discards it.
 */

const { signPrincipal } = require('@ress/auth');
const products = require('@ress/products');
const audit = require('@ress/audit');
const PortalUser = require('../models/PortalUser');

const HANDOFF_TTL_SECONDS = 300; // 5 minutes — Portal mints on click, so
                                  // there's no reason for it to live longer.

// Where to point browsers for each product handoff. In dev these are
// hardcoded localhost URLs; prod reads them from env at boot.
function _productBaseUrl(productKey) {
    const overrides = {
        ancorh:      process.env.ANCORH_BASE_URL      || 'http://localhost:3000',
        aegismm:     process.env.AEGISMM_BASE_URL     || null,
        marketforge: process.env.MARKETFORGE_BASE_URL || 'http://localhost:3100',
        docvault:    process.env.CONTENT_SUITE_BASE_URL || 'http://localhost:4300',
        assetforge:  process.env.CONTENT_SUITE_BASE_URL || 'http://localhost:4300',
        // ELS itself
        licenses:    process.env.LICENSE_SERVER_URL   || 'http://localhost:5001',
        // RTP — populated when P3 lands
        training:    process.env.TRAINING_CENTER_URL  || null,
    };
    return overrides[productKey];
}

async function handoff(req, res) {
    try {
        const target = String(req.params.product || '').toLowerCase();

        // 'licenses' and 'training' are portal-tile shortcuts that point at
        // service URLs rather than product-registered products. Accept both
        // shapes.
        const isTileShortcut = target === 'licenses' || target === 'training';
        if (!isTileShortcut && !products.has(target)) {
            return res.status(404).json({ error: `Unknown product '${target}'.` });
        }

        // Only re-check product access for real products; the tile
        // shortcuts (Licenses admin, Training admin) are gated by role
        // instead (any admin can reach them today).
        if (!isTileShortcut) {
            const access = (req.principal.products || []).includes(target);
            if (!access) {
                return res.status(403).json({ error: `No access to product '${target}'.` });
            }
        }

        // Re-hydrate the user so a role revocation since token issue
        // takes effect immediately.
        const user = await PortalUser.findById(req.principal.sub);
        if (!user || !user.isActive) return res.status(401).json({ error: 'User no longer valid.' });

        // Mint the scoped token. The audience marks it as intended for the
        // downstream product; consumers reject tokens with the wrong aud.
        const scopedToken = signPrincipal({
            sub:       user.id,
            email:     user.email,
            roles:     user.roles,
            products:  [target],
            clientId:  user.clientId,
            partnerId: user.partnerId,
        }, { ttl: HANDOFF_TTL_SECONDS });

        const baseUrl = _productBaseUrl(target);
        if (!baseUrl) {
            return res.status(503).json({ error: `No target URL configured for '${target}'.` });
        }

        await audit.write({
            service: 'portal',
            action: 'sso.handoff',
            actorId: user.id,
            actorEmail: user.email,
            targetType: 'Product',
            targetId: target,
            changes: {},
            context: { ip: req.ip, userAgent: req.headers['user-agent'] },
        });

        // Fragment so the token never appears in referer / server logs.
        return res.redirect(`${baseUrl}/#token=${encodeURIComponent(scopedToken)}`);
    } catch (err) {
        req.log?.error?.(`sso handoff error: ${err.message}`);
        return res.status(500).json({ error: 'Internal server error.' });
    }
}

module.exports = { handoff };
