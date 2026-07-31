'use strict';
/**
 * @ress/entitlements — declarative Product × Tier → Track mapping.
 *
 * When ELS issues a license, RTP needs to know which training tracks to
 * auto-enroll the license's users into. That mapping lives here as data,
 * NOT scattered across ELS or RTP. Anyone editing the enrollment rules
 * changes this one file.
 *
 * Shape:
 *   { <product>: { <tier>: [<trackSlug>, ...], _default: [<trackSlug>, ...] } }
 *
 * The `_default` key is the fallback when a specific tier isn't listed
 * (e.g. every Ancorh tier gets ancorh-full unless a richer tier adds more).
 * Higher tiers include everything from lower tiers by convention — kept
 * explicit here so a reader doesn't have to guess.
 *
 * Track slugs must match tracks that exist in RTP's `tracks` table
 * (product_key + slug). Unknown slugs are logged and skipped when the
 * bridge runs — a mismatch shouldn't block license issuance.
 */

const TIER_TO_TRACKS = {
    ancorh: {
        _default:     ['ancorh-full'],
        Free:         ['ancorh-full'],
        Starter:      ['ancorh-full'],
        Professional: ['ancorh-full'],
        Enterprise:   ['ancorh-full'],
        // Future: compliance add-ons that ride on top:
        //   Enterprise+HIPAA: ['ancorh-full', 'ancorh-hipaa']
    },
    aegismm: {
        _default:     ['aegismm-full'],
        Free:         ['aegismm-full'],
        Team:         ['aegismm-full'],
        Business:     ['aegismm-full'],
        Enterprise:   ['aegismm-full'],
    },
    // Products without training content are absent by design — the bridge
    // no-ops when tierToTracks() returns []. Add here as tracks land.
};

/**
 * Look up the training tracks a (product, tier) unlocks.
 * @param {string} product  Product key from @ress/products
 * @param {string} tier     Tier name (case-sensitive; matches ELS's catalog)
 * @returns {string[]}      Track slugs — empty array if nothing configured
 */
function tierToTracks(product, tier) {
    const p = TIER_TO_TRACKS[String(product || '').toLowerCase()];
    if (!p) return [];
    const explicit = tier && p[tier];
    if (explicit) return [...explicit];
    return p._default ? [...p._default] : [];
}

/**
 * Every track slug the entitlements table references. Useful for a
 * consistency check at boot ("do all my slugs exist in RTP?").
 */
function allTrackSlugs() {
    const set = new Set();
    for (const p of Object.values(TIER_TO_TRACKS)) {
        for (const key of Object.keys(p)) {
            for (const slug of p[key] || []) set.add(slug);
        }
    }
    return [...set];
}

module.exports = { TIER_TO_TRACKS, tierToTracks, allTrackSlugs };
