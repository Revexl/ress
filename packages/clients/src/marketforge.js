'use strict';
/**
 * MarketForge client — outbound calls from RESS into the MarketForge
 * product (which stays in its own repo, `c:\marketforge`).
 *
 * Primary use case: SSO handoff. When a portal user clicks the
 * "Marketing" tile, RESS mints a scoped JWT and hands off; MarketForge
 * accepts RESS-issued tokens once its Partner extension (P7) lands.
 *
 * Secondary use case: publish-back events. If MarketForge chooses to
 * publish `publication.published` via HTTP webhook instead of the shared
 * bus, the receiver lives on RESS's side and this client is used for
 * any reverse calls (metadata fetch, brand-token sync).
 *
 * P0: constructor + config shape only.
 */
module.exports = function createMarketForgeClient(opts = {}) {
    const cfg = {
        baseUrl: opts.baseUrl || process.env.MARKETFORGE_BASE_URL || 'http://localhost:3100',
    };
    return {
        _config: cfg,
        // TODO(P2): ssoHandoffUrl(principal, target?)
        // TODO(P7): getPartner(id), listCampaignsForPartner(id), ...
    };
};
