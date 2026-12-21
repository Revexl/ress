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
    // ── Portfolio placeholders — registered so ELS's catalog cross-check
    //    passes today; each product owner fills the display/tagline as it
    //    firms up. `status: 'draft'` mirrors ELS's own placeholder marker. ──
    uplift: {
        key:         'uplift',
        displayName: 'Uplift',
        status:      'draft',
        tagline:     'HR + workforce enablement (product page pending)',
        brand:       { primary: '#EC4899', logo: null },
    },
    ccass: {
        key:         'ccass',
        displayName: 'CCASS',
        status:      'draft',
        tagline:     'Customer care & assistance suite (product page pending)',
        brand:       { primary: '#3B82F6', logo: null },
    },
    provena: {
        key:         'provena',
        displayName: 'Provena',
        status:      'draft',
        tagline:     'Provenance platform (product page pending)',
        brand:       { primary: '#14B8A6', logo: null },
    },
    vaeloq: {
        key:         'vaeloq',
        displayName: 'Vaeloq',
        status:      'draft',
        tagline:     'Portfolio-tier product (product page pending)',
        brand:       { primary: '#8B5CF6', logo: null },
    },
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

// ── Per-product module manifests ────────────────────────────────────────
// Each product may export its own enriched module catalog (what each
// module does, which tier grants it, what it requires). The License
// Server consumes these when a licence is generated and when the
// wizard renders Step 4. New products add their manifest the same way.
const ancorhModules = require('./ancorh-modules');

const MODULE_MANIFESTS = {
    ancorh: ancorhModules,
};

/**
 * Enriched module manifest for a product, or null if the product doesn't
 * publish one yet (placeholder products like `uplift`, `ccass` currently
 * fall in this bucket until each owner ships their own manifest).
 */
function getModuleManifest(productKey) {
    return MODULE_MANIFESTS[productKey] || null;
}

module.exports = { PRODUCTS, list, get, has, getModuleManifest };
