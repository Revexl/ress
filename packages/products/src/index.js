'use strict';
/**
 * @ress/products — the Revexl product registry.
 *
 * Single source of truth for what "a product" is inside RESS. The full
 * license-server product catalog (tiers, module lists, price points,
 * key prefixes, deployment modes) will be ported from
 * `ancorh/license-server/src/products/catalog.js` in P1 when ELS moves
 * into services/. For P0 we ship only the identifier + display shape
 * every consumer needs to render a tile or scope a query.
 *
 * Adding a product = adding an entry here. Every consumer picks it up:
 *   - Portal tile grid
 *   - RTP track catalog (Product × Tier → Track[] mapping)
 *   - MarketForge Partner extension (productsAuthorized[])
 *   - Content Suite tenant filters
 */

const PRODUCTS = {
    ancorh: {
        key:         'ancorh',
        displayName: 'Ancorh',
        status:      'ga',
        tagline:     'Enterprise Facility & Compliance Management',
        brand:       { primary: '#0F766E', logo: null },
    },
    aegismm: {
        key:         'aegismm',
        displayName: 'AegisMM',
        status:      'ga',
        tagline:     'Private-first multimodal RAG + Knowledge Management',
        brand:       { primary: '#1E293B', logo: null },
    },
    marketforge: {
        key:         'marketforge',
        displayName: 'MarketForge',
        status:      'beta',
        tagline:     'Grounded marketing platform with cited content generation',
        brand:       { primary: '#7C3AED', logo: null },
    },
    docvault: {
        key:         'docvault',
        displayName: 'DocVault',
        status:      'ga',
        tagline:     'Document management with approval workflow',
        brand:       { primary: '#0EA5E9', logo: null },
    },
    assetforge: {
        key:         'assetforge',
        displayName: 'AssetForge',
        status:      'ga',
        tagline:     'Digital asset management with rendition pipeline',
        brand:       { primary: '#F59E0B', logo: null },
    },
    // Placeholder for future entries — Uplift, CCASS, Provena, Vaeloq, …
};

function list() {
    return Object.values(PRODUCTS);
}

function get(key) {
    return PRODUCTS[key] || null;
}

function has(key) {
    return Object.prototype.hasOwnProperty.call(PRODUCTS, key);
}

module.exports = { PRODUCTS, list, get, has };
