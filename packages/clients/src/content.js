'use strict';
/**
 * Content Suite client — thin wrapper over the DocVault + AssetForge
 * public HTTP API (the same one @rxl/content-sdk exposes to any consumer).
 *
 * The Suite lives at rxl-content/apps/content-suite (defaults to :4300
 * in dev). Auth is a signed JWT the Suite mints via POST /v1/token from
 * an app id + secret registered with the Suite.
 *
 * P0: constructor + config shape only. Real methods (assets.create,
 * versions.get, etc) land in P2 when the Portal starts brokering
 * SSO into Content Suite.
 */
module.exports = function createContentClient(opts = {}) {
    const cfg = {
        baseUrl:   opts.baseUrl   || process.env.CONTENT_SUITE_BASE_URL || 'http://localhost:4300',
        appId:     opts.appId     || process.env.CONTENT_SUITE_APP_ID,
        appSecret: opts.appSecret || process.env.CONTENT_SUITE_APP_SECRET,
    };
    return {
        _config: cfg,
        // TODO(P2): token(scope[]), assets.*, versions.*, search.*
    };
};
