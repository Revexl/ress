/**
 * Product catalog — the multi-product registry for the shared license server.
 *
 * The license server was originally single-product (Ancorh). This registry adds a
 * `product` dimension so ONE license server can issue, sign, meter, and bill licenses
 * for the whole Revexl portfolio (Ancorh, AegisMM, CCASS, Provena, Uplift, MarketForge,
 * Vaeloq, and anything added later). Each product declares its own key prefix, tiers,
 * module catalog, price points, and deployment modes here; the rest of the server
 * (keygen, signer, revenue, validation) reads from this file instead of hard-coding
 * Ancorh's shape.
 *
 * Backward compatibility: `ancorh` mirrors the original DEFAULT_MODULES/keyPrefix, so
 * existing Ancorh licenses and flows behave exactly as before (product defaults to
 * 'ancorh' everywhere it isn't supplied).
 *
 * `mrr` on each tier is the blended per-account monthly revenue assumption used by the
 * revenue dashboard; `priceMonthly` is the published self-serve list price. Keeping both
 * mirrors the original Ancorh model (list price vs. modelled ACV).
 */

// ── Ancorh module catalog ────────────────────────────────────────────────
// Sourced from @ress/products' Ancorh manifest. Previously these lists were
// generic SaaS placeholders (crm, lead_scoring, marketing_automation,
// gantt_charts, sprint_management, bug_tracking, property_lease_management,
// ci_cd_integration, blockchain_audit, quantum_ready, dedicated_support)
// that had no backend here. The licence wizard was granting modules that
// don't exist. Now every entry has a real backend route behind it; see
// packages/products/src/ancorh-modules.js.
const ancorhManifest = (() => {
  try {
    return require('@ress/products').getModuleManifest('ancorh');
  } catch (err) {
    // Resolving @ress/products can only fail when ELS is running outside the
    // workspace. The cross-check below prints a clear message either way.
    return null;
  }
})();

const ANCORH_FREE_MODULES         = ancorhManifest ? ancorhManifest.modulesForTier('Free')         : [];
const ANCORH_STARTER_MODULES      = ancorhManifest ? ancorhManifest.modulesForTier('Starter')      : [];
const ANCORH_PROFESSIONAL_MODULES = ancorhManifest ? ancorhManifest.modulesForTier('Professional') : [];
const ANCORH_ENTERPRISE_MODULES   = ancorhManifest ? ancorhManifest.modulesForTier('Enterprise')   : [];

// ── AegisMM module catalog (private-first, fully-local multimodal RAG + KM) ──
// Value metric differs from a seat-only SaaS: AegisMM is compute-bound and licensed
// per deployment/instance, with capacity limits (seats, workspaces, chunks, packs)
// carried in `limits` and domain packs sold as add-ons.
const AEGIS_CORE = [
  'ask', 'ingest_documents', 'citations', 'citation_reader', 'streaming', 'hybrid_search',
];
const AEGIS_TEAM = [
  ...AEGIS_CORE, 'ingest_images', 'ingest_audio', 'ingest_video',
  'rerank', 'confidence_abstention', 'generate_artifacts', 'regenerate',
  'export_docx_pptx_pdf', 'user_management',
];
const AEGIS_BUSINESS = [
  ...AEGIS_TEAM, 'workspaces_matters', 'conflict_walls', 'doc_kinds', 'authorities',
  'pii_vault', 'secret_redaction', 'multilingual_query', 'rtl',
  'knowledge_map', 'curation', 'subscriptions', 'validation_review', 'api_access',
];
const AEGIS_ENTERPRISE = [
  ...AEGIS_BUSINESS, 'code_ingestion', 'code_aware_chunking', 'pii_ner',
  'custom_domain_packs', 'sso', 'air_gap', 'fleet_control_plane',
  'observability_audit', 'usage_metering', 'white_label', 'folder_import_s3',
];

// asModules accepts either an array of string keys (legacy / placeholder /
// AegisMM style) or an array of enriched module objects from a manifest.
// Enriched entries pass through with metadata intact so the Generate-License
// UI can show descriptions, categories, dependencies and backend paths on
// click. Legacy string entries get wrapped as { key, enabled } with no
// metadata — the UI handles both.
const asModules = (items) => items.map((item) => {
  if (item && typeof item === 'object' && item.key) {
    return { ...item, enabled: true };
  }
  return { key: item, enabled: true };
});

const PRODUCTS = {
  // ───────────────────────── Ancorh (existing, unchanged) ─────────────────────
  ancorh: {
    displayName: 'Ancorh',
    status: 'ga',
    keyPrefix: 'ANCH',
    valueMetric: 'per_seat',
    deploymentModes: ['saas', 'dedicated', 'on-premise'],
    tiers: {
      Free:         { priceMonthly: 0,   mrr: 0,    userLimit: 5,   modules: asModules(ANCORH_FREE_MODULES) },
      Starter:      { priceMonthly: 49,  mrr: 500,  userLimit: 25,  modules: asModules(ANCORH_STARTER_MODULES) },
      Professional: { priceMonthly: 199, mrr: 1500, userLimit: 100, modules: asModules(ANCORH_PROFESSIONAL_MODULES) },
      Enterprise:   { priceMonthly: 499, mrr: 3500, userLimit: 500, modules: asModules(ANCORH_ENTERPRISE_MODULES) },
    },
  },

  // ───────────────────────── AegisMM (new) ────────────────────────────────────
  aegismm: {
    displayName: 'AegisMM',
    status: 'ga',
    keyPrefix: 'AEGS',
    valueMetric: 'per_instance',   // one deployment per organisation; capacity + packs on top
    deploymentModes: ['saas', 'dedicated', 'on-premise'],   // cloud managed | dedicated cloud | on-prem/air-gap
    // Domain packs sold as add-ons (see ADDONS below), not baked into tiers.
    tiers: {
      Evaluation: {
        priceMonthly: 0, mrr: 0,
        userLimit: 3,
        limits: { seats: 3, workspaces: 1, chunks: 25000, packs: 1 },
        modules: asModules([...AEGIS_CORE, 'user_management']),
      },
      Team: {
        priceMonthly: 1500, mrr: 1500,
        userLimit: 10,
        limits: { seats: 10, workspaces: 3, chunks: 100000, packs: 1 },
        modules: asModules(AEGIS_TEAM),
      },
      Business: {
        priceMonthly: 4000, mrr: 4000,
        userLimit: 50,
        limits: { seats: 50, workspaces: 25, chunks: 1000000, packs: 3 },
        modules: asModules(AEGIS_BUSINESS),
      },
      Enterprise: {
        priceMonthly: 9000, mrr: 9000,
        userLimit: null,   // unlimited
        limits: { seats: null, workspaces: null, chunks: null, packs: null },
        modules: asModules(AEGIS_ENTERPRISE),
      },
    },
    addons: {
      pack_legal:         { label: 'Legal domain pack',         priceMonthly: 1000 },
      pack_clinical:      { label: 'Clinical domain pack',      priceMonthly: 1000 },
      pack_manufacturing: { label: 'Manufacturing domain pack', priceMonthly: 1000 },
      pack_technology:    { label: 'Technology domain pack',    priceMonthly: 1000 },
      pack_academic:      { label: 'Academic domain pack',      priceMonthly: 1000 },
      gpu_compute:        { label: 'Dedicated GPU compute (cloud)', priceMonthly: 1500 },
      premium_sla:        { label: 'Premium support + SLA',     priceMonthly: 1200 },
    },
  },

  // ─────────── Portfolio placeholders — one server, many products ──────────────
  // Registered so the multi-product structure exists now; each product owner fills
  // in real tiers/modules/pricing. status:'draft' keeps them out of live billing.
  ccass:       _placeholder('CCASS', 'CCAS'),
  provena:     _placeholder('Provena', 'PRVN'),
  uplift:      _placeholder('Uplift', 'UPLF'),
  marketforge: _placeholder('MarketForge', 'MKTF'),
  vaeloq:      _placeholder('Vaeloq', 'VALQ'),
};

function _placeholder(displayName, keyPrefix) {
  return {
    displayName,
    status: 'draft',
    keyPrefix,
    valueMetric: 'per_seat',
    deploymentModes: ['saas', 'dedicated', 'on-premise'],
    tiers: {
      Free:         { priceMonthly: 0,   mrr: 0,    userLimit: 5,   modules: asModules(['core']) },
      Starter:      { priceMonthly: 49,  mrr: 500,  userLimit: 25,  modules: asModules(['core']) },
      Professional: { priceMonthly: 199, mrr: 1500, userLimit: 100, modules: asModules(['core']) },
      Enterprise:   { priceMonthly: 499, mrr: 3500, userLimit: 500, modules: asModules(['core']) },
    },
  };
}

const DEFAULT_PRODUCT = 'ancorh';

// ── RESS cross-check (P1) ────────────────────────────────────────────────
// @ress/products is the identity source of truth for "does this product
// exist in the Revexl portfolio?" ELS's catalog carries the license-shape
// data (tiers, modules, prices, keyPrefix); every ELS product MUST also
// be declared in @ress/products. This runs at module load so a drift
// (someone adds a product here without registering it there, or vice
// versa for one that should be licensable) is caught immediately, not
// after it's already served a request.
try {
  const ressProducts = require('@ress/products');
  for (const key of Object.keys(PRODUCTS)) {
    if (!ressProducts.has(key)) {
      throw new Error(
        `catalog.js declares product "${key}" but @ress/products does not know about it. ` +
        `Add it to c:\\ress\\packages\\products\\src\\index.js first.`
      );
    }
  }
} catch (err) {
  // Rethrow with a stable prefix so a boot log grep finds it fast.
  if (err && err.code === 'MODULE_NOT_FOUND') {
    // ELS running outside the RESS workspace (e.g. legacy standalone dev).
    // Log once and skip — the assert is a strict-mode belt, not a hard prereq.
    console.warn('[catalog] @ress/products not resolvable — cross-check skipped');
  } else {
    throw err;
  }
}

function getProduct(product) {
  return PRODUCTS[product] || PRODUCTS[DEFAULT_PRODUCT];
}

function getTier(product, tier) {
  const p = getProduct(product);
  return p.tiers[tier] || null;
}

/** Modules for a (product, tier), as fresh copies (safe to mutate on the license). */
function modulesFor(product, tier) {
  const t = getTier(product, tier);
  if (!t) return [];
  return t.modules.map((m) => ({ ...m }));
}

/** Capacity limits for a (product, tier), or {} if the product isn't capacity-metered. */
function limitsFor(product, tier) {
  const t = getTier(product, tier);
  return (t && t.limits) ? { ...t.limits } : {};
}

/** Blended monthly revenue assumption for a (product, tier) — used by the revenue dashboard. */
function mrrFor(product, tier) {
  const t = getTier(product, tier);
  return t ? (t.mrr || 0) : 0;
}

function keyPrefixFor(product) {
  return getProduct(product).keyPrefix || 'ANCH';
}

function isKnownProduct(product) {
  return Object.prototype.hasOwnProperty.call(PRODUCTS, product);
}

function listProducts() {
  return Object.entries(PRODUCTS).map(([key, p]) => ({
    key, displayName: p.displayName, status: p.status, keyPrefix: p.keyPrefix,
    valueMetric: p.valueMetric, tiers: Object.keys(p.tiers),
  }));
}

module.exports = {
  PRODUCTS, DEFAULT_PRODUCT,
  getProduct, getTier, modulesFor, limitsFor, mrrFor, keyPrefixFor,
  isKnownProduct, listProducts,
};
