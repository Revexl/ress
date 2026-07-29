'use strict';
/**
 * @ress/clients — outbound integrations.
 *
 * Every external system RESS talks to lives behind one of these clients.
 * Concentrating them means one place to swap base URLs / auth /
 * retry policy, and one place to mock in tests.
 *
 * P0 ships client shells (constructor + config); real methods land in
 * the phase that first needs them (P2 for Content/MarketForge SSO, P6
 * for Zoom + Teams).
 */

module.exports = {
    createContentClient:     require('./content'),
    createMarketForgeClient: require('./marketforge'),
    createZoomClient:        require('./zoom'),
    createTeamsClient:       require('./teams'),
};
