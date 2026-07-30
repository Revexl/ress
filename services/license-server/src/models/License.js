const mongoose = require('mongoose');
const crypto = require('crypto');
const catalog = require('../products/catalog');

const TIER_CODES = {
  Free: 'FRE',
  Starter: 'STR',
  Professional: 'PRO',
  Enterprise: 'ENT',
};

const DEFAULT_MODULES = {
  Free: [
    { key: 'core', enabled: true },
    { key: 'dashboard', enabled: true },
    { key: 'basic_reports', enabled: true },
    { key: 'user_management', enabled: true },
    { key: 'notifications', enabled: true },
  ],
  Starter: [
    { key: 'core', enabled: true },
    { key: 'dashboard', enabled: true },
    { key: 'basic_reports', enabled: true },
    { key: 'advanced_reports', enabled: true },
    { key: 'user_management', enabled: true },
    { key: 'notifications', enabled: true },
    { key: 'email_integration', enabled: true },
    { key: 'calendar', enabled: true },
    { key: 'file_storage', enabled: true },
    { key: 'api_access', enabled: true },
    { key: 'custom_fields', enabled: true },
    { key: 'import_export', enabled: true },
    { key: 'audit_trail', enabled: true },
  ],
  Professional: [],
  Enterprise: [],
};

// Generate Professional (51 modules) and Enterprise (69 modules)
const professionalExtras = [
  'workflow_automation', 'crm', 'project_management', 'time_tracking',
  'invoicing', 'budgeting', 'inventory', 'purchase_orders', 'sales_pipeline',
  'lead_scoring', 'marketing_automation', 'sms_integration', 'webhooks',
  'sso', 'two_factor_auth', 'role_based_access', 'data_encryption',
  'backup_restore', 'multi_currency', 'multi_language', 'custom_branding',
  'white_label', 'sandbox_environment', 'version_control', 'approval_workflows',
  'document_management', 'e_signatures', 'compliance_reports', 'kpi_dashboards',
  'forecasting', 'resource_planning', 'gantt_charts', 'kanban_boards',
  'sprint_management', 'bug_tracking', 'release_management', 'ci_cd_integration',
  'performance_monitoring',
  'property_lease_management',
];

DEFAULT_MODULES.Professional = [
  ...DEFAULT_MODULES.Starter,
  ...professionalExtras.map((key) => ({ key, enabled: true })),
];

const enterpriseExtras = [
  'ai_insights', 'machine_learning', 'predictive_analytics', 'custom_ml_models',
  'data_lake', 'real_time_streaming', 'edge_computing', 'iot_integration',
  'disaster_recovery', 'geo_redundancy',
  'sla_management', 'custom_integrations', 'on_premise_deploy',
  'air_gap_support', 'hipaa_compliance',
];

DEFAULT_MODULES.Enterprise = [
  ...DEFAULT_MODULES.Professional,
  ...enterpriseExtras.map((key) => ({ key, enabled: true })),
];

const licenseSchema = new mongoose.Schema(
  {
    licenseId: {
      type: String,
      required: true,
      unique: true,
      default: () => `LIC-${crypto.randomBytes(4).toString('hex').toUpperCase()}`,
    },
    licenseKey: { type: String, required: true, unique: true },
    client: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Client',
      required: true,
    },
    // Which product in the portfolio this license is for (multi-product license server).
    // Defaults to 'ancorh' so every pre-existing license keeps its original behaviour.
    product: {
      type: String,
      default: 'ancorh',
      index: true,
    },
    tier: {
      // Tier names vary per product (Ancorh: Free/Starter/Professional/Enterprise;
      // AegisMM: Evaluation/Team/Business/Enterprise), so no cross-product enum here —
      // validity is enforced against the product's catalog at create time.
      type: String,
      required: true,
    },
    modules: [
      {
        key: { type: String },
        enabled: { type: Boolean, default: true },
        _id: false,
      },
    ],
    addons: [{ type: String }],
    userLimit: { type: Number, default: 10 },
    // Capacity limits for products metered on more than seats (e.g. AegisMM: per-instance
    // with workspace/corpus caps). null on any field = unlimited / not enforced.
    limits: {
      seats:      { type: Number, default: null },
      workspaces: { type: Number, default: null },
      chunks:     { type: Number, default: null },
      packs:      { type: Number, default: null },
    },
    perpetual: { type: Boolean, default: false },
    expiresAt: { type: Date, default: null },
    isActive: { type: Boolean, default: true },
    issuedAt: { type: Date, default: Date.now },
    lastValidatedAt: { type: Date },
    lastHeartbeatAt: { type: Date },
    deploymentType: {
      type: String,
      enum: ['saas', 'dedicated', 'on-premise'],
    },
    instanceUrl: { type: String, trim: true },
    version: { type: Number, default: 1 },
    previousKeys: [{ type: String }],
    revokedAt: { type: Date },
    revokeReason: { type: String },
    stripeSubscriptionId: { type: String, trim: true },

    // ── White-Label & Region Lock ────────────────────────
    whiteLabel: {
      enabled: { type: Boolean, default: false },
      brandName: String,           // e.g., "TowerPro", "FacilityHub"
      brandLogo: String,           // URL to logo
      codeTransferred: { type: Boolean, default: false },
      transferDate: Date,
      codeVersion: String,         // version of code distributed
    },
    allowedRegions: [{             // empty = unrestricted
      type: String,                // ISO country codes: 'SD', 'MR', 'SN', 'AE', etc.
    }],
    allowedInstanceCount: { type: Number, default: 1 }, // max concurrent instances
    knownInstances: [{
      fingerprint: String,         // hardware fingerprint hash
      hostname: String,
      firstSeen: { type: Date, default: Date.now },
      lastSeen: Date,
      ipAddress: String,
      version: String,
      status: { type: String, enum: ['authorized', 'suspicious', 'blocked'], default: 'authorized' },
    }],
    integrityAlerts: [{
      timestamp: { type: Date, default: Date.now },
      type: { type: String, enum: ['tamper', 'region_violation', 'instance_limit', 'unknown_instance'] },
      details: String,
      fingerprint: String,
      resolved: { type: Boolean, default: false },
    }],
  },
  { timestamps: true }
);

licenseSchema.index({ client: 1 });
licenseSchema.index({ tier: 1 });
licenseSchema.index({ isActive: 1 });
licenseSchema.index({ expiresAt: 1 });

licenseSchema.statics.generateKey = function (tier, product = catalog.DEFAULT_PRODUCT) {
  const prefix = catalog.keyPrefixFor(product);
  const code = TIER_CODES[tier] || (tier ? tier.slice(0, 3).toUpperCase() : 'UNK');
  const year = new Date().getFullYear();
  const hex = crypto.randomBytes(8).toString('hex').toUpperCase();
  return `${prefix}-${code}-${year}-${hex}`;
};

licenseSchema.statics.modulesForTier = function (tier, product = catalog.DEFAULT_PRODUCT) {
  // Ancorh keeps its original in-model catalog for exact backward compatibility; every
  // other product resolves its modules through the shared product registry.
  if (product === catalog.DEFAULT_PRODUCT) {
    return (DEFAULT_MODULES[tier] || DEFAULT_MODULES.Free).map((m) => ({ ...m }));
  }
  return catalog.modulesFor(product, tier);
};

// Capacity limits for a (tier, product) — {} for seat-only products like Ancorh.
licenseSchema.statics.limitsForTier = function (tier, product = catalog.DEFAULT_PRODUCT) {
  return catalog.limitsFor(product, tier);
};

licenseSchema.methods.isModuleEnabled = function (moduleKey) {
  const mod = this.modules.find((m) => m.key === moduleKey);
  return mod ? mod.enabled : false;
};

licenseSchema.methods.isExpired = function () {
  if (this.perpetual) return false;
  if (!this.expiresAt) return false;
  return new Date() > this.expiresAt;
};

licenseSchema.methods.daysUntilExpiry = function () {
  if (this.perpetual) return null;
  if (!this.expiresAt) return null;
  const diff = this.expiresAt.getTime() - Date.now();
  return Math.ceil(diff / (1000 * 60 * 60 * 24));
};

module.exports = mongoose.model('License', licenseSchema);
