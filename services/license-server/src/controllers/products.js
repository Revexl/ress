const catalog = require('../products/catalog');

/**
 * GET /api/products
 *
 * The product catalog, flattened for the licence wizard.
 *
 * Before this existed the wizard carried its own copy of the tier names,
 * module lists and user limits as literals, because there was no way to ask
 * the server for them. That copy had already drifted: it offered Ancorh
 * Professional 51 modules where the server grants 52, and Enterprise 69 where
 * the server grants 67 -- three of which (blockchain_audit, quantum_ready,
 * dedicated_support) do not exist server-side at all. The wizard was
 * describing a licence the server would not issue.
 *
 * Per-tier modules are returned as plain keys; the server still recomputes
 * the authoritative list from this same catalog at create time, so this is
 * for display and never becomes the source of what is granted.
 */
function listProducts(req, res) {
    const products = catalog.listProducts().map((product) => ({
        key:         product.key,
        displayName: product.displayName,
        status:      product.status,
        keyPrefix:   product.keyPrefix,
        valueMetric: product.valueMetric,
        tiers: (product.tiers || []).map((name) => {
            const tier = catalog.getTier(product.key, name) || {};
            return {
                name,
                priceMonthly: typeof tier.priceMonthly === 'number' ? tier.priceMonthly : null,
                userLimit:    typeof tier.userLimit === 'number' ? tier.userLimit : null,
                limits:       catalog.limitsFor(product.key, name) || {},
                // Pass the full enriched module object through — the UI needs
                // name / category / description / includes / requires /
                // backendPaths / tier / status to render each module as a
                // clickable card with a detail drawer. Previously this was
                // stripped to just the key, which is why Step 4 could only
                // ever show a checkbox and a prettified identifier.
                modules:      (tier.modules || []).map((m) => (
                    m && typeof m === 'object'
                        ? { ...m }
                        : { key: m, enabled: true }
                )),
            };
        }),
    }));

    return res.json({ defaultProduct: catalog.DEFAULT_PRODUCT, products });
}

module.exports = { listProducts };
