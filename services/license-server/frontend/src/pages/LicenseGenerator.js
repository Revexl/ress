import React, { useState, useEffect } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import api from '../api';

// The tier names, module lists and user limits used to be hardcoded here.
// They are now fetched from GET /api/products, because a second copy of the
// catalog had already drifted from the server's: this file offered Ancorh
// Professional 51 modules where the server grants 52, and Enterprise 69
// where it grants 67 -- three of which did not exist server-side at all.
// Tier names are per-product (Ancorh: Free/Starter/Professional/Enterprise;
// AegisMM: Evaluation/Team/Business/Enterprise), so they cannot be a
// constant here even in principle.

const EXPIRY_OPTIONS = [
  { label: '1 Year', value: '1y' },
  { label: '2 Years', value: '2y' },
  { label: '3 Years', value: '3y' },
  { label: 'Perpetual', value: 'perpetual' },
  { label: 'Custom Date', value: 'custom' },
];

const STEP_LABELS = [
  'Client',
  'Product',
  'Tier',
  'Modules',
  'Users',
  'Expiry',
  'Deployment',
  'White-Label',
  'Review',
  'Done',
];

const COUNTRY_OPTIONS = [
  { code: 'SD', name: 'Sudan' }, { code: 'MR', name: 'Mauritania' }, { code: 'SN', name: 'Senegal' },
  { code: 'AE', name: 'UAE' }, { code: 'OM', name: 'Oman' }, { code: 'SA', name: 'Saudi Arabia' },
  { code: 'IN', name: 'India' }, { code: 'PK', name: 'Pakistan' }, { code: 'EG', name: 'Egypt' },
  { code: 'NG', name: 'Nigeria' }, { code: 'KE', name: 'Kenya' }, { code: 'ZA', name: 'South Africa' },
  { code: 'US', name: 'United States' }, { code: 'GB', name: 'United Kingdom' }, { code: 'DE', name: 'Germany' },
  { code: 'FR', name: 'France' }, { code: 'JP', name: 'Japan' }, { code: 'AU', name: 'Australia' },
  { code: 'MY', name: 'Malaysia' }, { code: 'SG', name: 'Singapore' },
];

function formatModuleName(key) {
  return key.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
}

// Stable category ordering for the Modules step. Any category not listed
// here (e.g. legacy modules missing metadata) falls into "Other" at the end.
const CATEGORY_ORDER = [
  'Foundation', 'Operations', 'Safety', 'Quality',
  'Vendor', 'Finance', 'Analytics', 'Advanced', 'Vertical',
];

function groupModulesByCategory(mods) {
  const buckets = new Map();
  for (const m of mods) {
    const cat = m.category || 'Other';
    if (!buckets.has(cat)) buckets.set(cat, []);
    buckets.get(cat).push(m);
  }
  const ordered = [];
  for (const cat of CATEGORY_ORDER) {
    if (buckets.has(cat)) {
      ordered.push({ category: cat, items: buckets.get(cat) });
      buckets.delete(cat);
    }
  }
  // Append any categories we didn't anticipate (alphabetical for stability).
  for (const cat of Array.from(buckets.keys()).sort()) {
    ordered.push({ category: cat, items: buckets.get(cat) });
  }
  return ordered;
}

/**
 * Slide-over panel showing a module's full detail. Rendered inside Step 4
 * when `activeModule` is set. Closes on Escape, on the backdrop, or on the
 * close button; lets the operator toggle the module directly from the drawer
 * without hunting for its card in the grid.
 */
function ModuleDetailDrawer({ module, allModules, onClose, onToggle }) {
  useEffect(() => {
    const onKey = (e) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  // Resolve dependency keys into display-ready references so the drawer can
  // show "requires: Work Orders" not "requires: work_orders".
  const resolveDep = (key) => {
    const found = allModules.find((m) => m.key === key);
    return found ? (found.name || formatModuleName(key)) : formatModuleName(key);
  };

  return (
    <div className="module-drawer-backdrop" onClick={onClose}>
      <aside className="module-drawer" onClick={(e) => e.stopPropagation()}>
        <header className="module-drawer-header">
          <div>
            <div className="module-drawer-category">{module.category || 'Module'}</div>
            <h3 className="module-drawer-title">{module.name || formatModuleName(module.key)}</h3>
            <div className="module-drawer-badges">
              {module.tier && <span className="module-drawer-badge tier">{module.tier} tier</span>}
              {module.status && (
                <span className={`module-drawer-badge status-${module.status}`}>{module.status}</span>
              )}
              <code className="module-drawer-key">{module.key}</code>
            </div>
          </div>
          <button type="button" className="module-drawer-close" onClick={onClose} aria-label="Close">×</button>
        </header>

        <div className="module-drawer-body">
          {module.description && (
            <section className="module-drawer-section">
              <h4>About</h4>
              <p>{module.description}</p>
            </section>
          )}

          {module.includes && module.includes.length > 0 && (
            <section className="module-drawer-section">
              <h4>What's included</h4>
              <ul>
                {module.includes.map((item, i) => (<li key={i}>{item}</li>))}
              </ul>
            </section>
          )}

          {module.requires && module.requires.length > 0 && (
            <section className="module-drawer-section">
              <h4>Requires</h4>
              <ul className="module-drawer-deps">
                {module.requires.map((depKey) => (
                  <li key={depKey}>{resolveDep(depKey)} <code>({depKey})</code></li>
                ))}
              </ul>
            </section>
          )}

          {module.backendPaths && module.backendPaths.length > 0 && (
            <section className="module-drawer-section">
              <h4>Backend surface</h4>
              <ul className="module-drawer-paths">
                {module.backendPaths.map((p) => (<li key={p}><code>{p}</code></li>))}
              </ul>
            </section>
          )}

          {!module.description && !module.includes && (
            <section className="module-drawer-section">
              <p className="text-sm text-muted">
                No descriptive metadata available for this module yet. The licence will still
                grant <code>{module.key}</code> at the server.
              </p>
            </section>
          )}
        </div>

        <footer className="module-drawer-footer">
          <label className="module-drawer-toggle">
            <input
              type="checkbox"
              checked={module.enabled}
              onChange={() => onToggle(module.key)}
            />
            <span>{module.enabled ? 'Included in this licence' : 'Not included'}</span>
          </label>
          <button type="button" className="btn btn-secondary" onClick={onClose}>Close</button>
        </footer>
      </aside>
    </div>
  );
}

function getExpiryDate(option, customDate) {
  if (option === 'perpetual') return null;
  if (option === 'custom') return customDate || null;
  const years = parseInt(option, 10);
  const d = new Date();
  d.setFullYear(d.getFullYear() + years);
  return d.toISOString().split('T')[0];
}

export default function LicenseGenerator() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const preselectedClientId = searchParams.get('clientId') || '';

  const [step, setStep] = useState(0);
  const [clients, setClients] = useState([]);
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState(null);
  const [copied, setCopied] = useState(false);

  // Wizard form state
  const [selectedClient, setSelectedClient] = useState(preselectedClientId);
  const [product, setProduct] = useState('');
  const [tier, setTier] = useState('Starter');
  const [modules, setModules] = useState([]);
  const [userLimit, setUserLimit] = useState(25);
  const [expiryOption, setExpiryOption] = useState('1y');
  const [customDate, setCustomDate] = useState('');
  const [deploymentType, setDeploymentType] = useState('saas');
  const [whiteLabelEnabled, setWhiteLabelEnabled] = useState(false);
  const [brandName, setBrandName] = useState('');
  const [codeTransferred, setCodeTransferred] = useState(false);
  const [allowedRegions, setAllowedRegions] = useState([]);
  const [allowedInstanceCount, setAllowedInstanceCount] = useState(1);

  // Which module (if any) is currently open in the Step 4 detail drawer.
  // Null when the drawer is closed; the full module object when open.
  const [activeModule, setActiveModule] = useState(null);

  useEffect(() => {
    loadClients();
    loadProducts();
  }, []);

  // Tier names are product-specific, so a tier selected for one product is
  // usually meaningless for the next: fall back to the new product's first.
  useEffect(() => {
    if (!currentProduct) return;
    const names = (currentProduct.tiers || []).map((t) => t.name);
    if (!names.includes(tier)) setTier(names[0] || '');
  }, [product, products]);

  useEffect(() => {
    // Auto-populate modules and user limit from the catalog's tier.
    // The API now returns enriched module objects ({key, name, category,
    // description, includes, requires, backendPaths, tier, status}); keep the
    // metadata so Step 4 can render a card + detail drawer. Legacy string
    // entries from products that haven't published a manifest yet still work.
    if (!currentTier) return;
    setModules((currentTier.modules || []).map((m) => (
      typeof m === 'object' && m !== null
        ? { ...m, enabled: m.enabled !== false }
        : { key: m, enabled: true }
    )));
    setUserLimit(currentTier.userLimit || 10);
  }, [product, tier, products]);

  const loadClients = async () => {
    try {
      const res = await api.get('/clients');
      setClients(res.data.clients || res.data || []);
    } catch (err) {
      console.error('Failed to load clients:', err);
    } finally {
      setLoading(false);
    }
  };

  const loadProducts = async () => {
    try {
      const res = await api.get('/products');
      const list = res.data.products || [];
      setProducts(list);
      // Default to the server's own default rather than assuming 'ancorh'.
      setProduct((prev) => prev || res.data.defaultProduct || (list[0] && list[0].key) || '');
    } catch (err) {
      console.error('Failed to load products:', err);
      setError('Could not load the product catalog.');
    }
  };

  const toggleModule = (key) => {
    setModules((prev) =>
      prev.map((m) => (m.key === key ? { ...m, enabled: !m.enabled } : m))
    );
  };

  const handleGenerate = async () => {
    setError('');
    setGenerating(true);

    const isPerpetual = expiryOption === 'perpetual';
    const expiresAt = isPerpetual ? null : getExpiryDate(expiryOption, customDate);

    try {
      const payload = {
        clientId: selectedClient,
        product,
        tier,
        modules: modules.filter((m) => m.enabled),
        userLimit,
        perpetual: isPerpetual,
        expiresAt,
        deploymentType,
      };

      // White-label fields
      if (whiteLabelEnabled) {
        payload.whiteLabel = {
          enabled: true,
          brandName: brandName || selectedClientObj?.company || '',
          codeTransferred,
          codeVersion: '2.0.0',
        };
        payload.allowedRegions = allowedRegions;
        payload.allowedInstanceCount = allowedInstanceCount;
      }

      const res = await api.post('/licenses', payload);

      setResult(res.data);
      setStep(9); // Done step
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to generate license.');
    } finally {
      setGenerating(false);
    }
  };

  const copyToClipboard = (text) => {
    navigator.clipboard.writeText(text).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    });
  };

  const selectedClientObj = clients.find((c) => c._id === selectedClient);
  const currentProduct = products.find((pr) => pr.key === product) || null;
  const productTiers = currentProduct ? (currentProduct.tiers || []) : [];
  const currentTier = productTiers.find((t) => t.name === tier) || null;
  const enabledModules = modules.filter((m) => m.enabled);
  const estimatedPrice = currentTier?.priceMonthly || 0;
  const isPerpetual = expiryOption === 'perpetual';
  const expiryDisplay = isPerpetual
    ? 'Perpetual'
    : expiryOption === 'custom'
    ? customDate || 'Not set'
    : EXPIRY_OPTIONS.find((o) => o.value === expiryOption)?.label || expiryOption;

  const canProceed = () => {
    switch (step) {
      case 0: return !!selectedClient;
      case 1: return !!tier;
      case 2: return enabledModules.length > 0;
      case 3: return userLimit > 0;
      case 4: return expiryOption !== 'custom' || !!customDate;
      case 5: return !!deploymentType;
      default: return true;
    }
  };

  if (loading) return <div className="loading">Loading...</div>;

  return (
    <div>
      <div className="page-header">
        <div>
          <h1>Generate License</h1>
          <p>Create a new license key step by step</p>
        </div>
      </div>

      {/* Wizard Steps Indicator */}
      {step < 7 && (
        <div className="wizard-steps">
          {STEP_LABELS.slice(0, 7).map((label, i) => (
            <div
              key={i}
              className={`wizard-step ${i === step ? 'active' : ''} ${i < step ? 'completed' : ''}`}
              onClick={() => i < step && setStep(i)}
            >
              <span className="step-number">Step {i + 1}</span>
              {label}
            </div>
          ))}
        </div>
      )}

      {error && <div className="alert alert-error">{error}</div>}

      <div className="wizard-body">
        {/* Step 0: Select Client */}
        {step === 0 && (
          <div>
            <h3 style={{ marginBottom: 16 }}>Select Client</h3>
            <div className="form-group">
              <label>Client</label>
              <select
                value={selectedClient}
                onChange={(e) => setSelectedClient(e.target.value)}
                style={{ maxWidth: 500 }}
              >
                <option value="">-- Select a client --</option>
                {clients.map((c) => (
                  <option key={c._id} value={c._id}>
                    {c.company} - {c.name} ({c.clientId})
                  </option>
                ))}
              </select>
            </div>
            {selectedClientObj && (
              <div className="mt-16" style={{ padding: 16, background: '#F1F5F9', borderRadius: 6 }}>
                <p><strong>{selectedClientObj.company}</strong></p>
                <p className="text-sm text-muted">
                  {selectedClientObj.contactEmail} | {selectedClientObj.deploymentType} | {selectedClientObj.paymentStatus}
                </p>
              </div>
            )}
          </div>
        )}

        {/* Step 1: Choose Product */}
        {step === 1 && (
          <div>
            <h3 style={{ marginBottom: 16 }}>Choose Product</h3>
            <p className="text-sm text-muted" style={{ marginBottom: 16 }}>
              The licence key prefix, the tier names and the modules granted all
              follow from this choice.
            </p>
            {products.length === 0 ? (
              <p className="text-muted">Loading the product catalog...</p>
            ) : (
              <div className="radio-group">
                {products.map((pr) => (
                  <label
                    key={pr.key}
                    className={`radio-option ${product === pr.key ? 'selected' : ''}`}
                    style={{ flex: '1 1 220px', flexDirection: 'column', alignItems: 'flex-start' }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <input
                        type="radio"
                        name="product"
                        value={pr.key}
                        checked={product === pr.key}
                        onChange={() => setProduct(pr.key)}
                      />
                      <strong>{pr.displayName}</strong>
                      {pr.status !== 'ga' && (
                        <span className="text-sm text-muted">({pr.status})</span>
                      )}
                    </div>
                    <span className="text-sm text-muted" style={{ marginTop: 4 }}>
                      {pr.keyPrefix}- | {(pr.tiers || []).length} tiers | {pr.valueMetric}
                    </span>
                  </label>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Step 2: Choose Tier -- tiers come from the selected product */}
        {step === 2 && (
          <div>
            <h3 style={{ marginBottom: 4 }}>Choose License Tier</h3>
            <p className="text-sm text-muted" style={{ marginBottom: 16 }}>
              {currentProduct ? currentProduct.displayName : 'No product selected'}
            </p>
            {productTiers.length === 0 ? (
              <p className="text-muted">This product has no tiers defined.</p>
            ) : (
              <div className="radio-group">
                {productTiers.map((t) => (
                  <label
                    key={t.name}
                    className={`radio-option ${tier === t.name ? 'selected' : ''}`}
                    style={{ flex: '1 1 200px', flexDirection: 'column', alignItems: 'flex-start' }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <input
                        type="radio"
                        name="tier"
                        value={t.name}
                        checked={tier === t.name}
                        onChange={() => setTier(t.name)}
                      />
                      <strong>{t.name}</strong>
                    </div>
                    <span className="text-sm text-muted" style={{ marginTop: 4 }}>
                      {(t.modules || []).length} modules
                      {t.userLimit !== null && ` | ${t.userLimit} users`}
                      {t.priceMonthly !== null && ` | $${t.priceMonthly}/mo`}
                    </span>
                  </label>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Step 2: Modules — grouped by category, each a clickable card with a detail drawer */}
        {step === 3 && (
          <div>
            <h3 style={{ marginBottom: 4 }}>Configure Modules</h3>
            <p className="text-sm text-muted mb-16">
              {enabledModules.length} of {modules.length} modules enabled for {tier} tier · click a card for details
            </p>
            {groupModulesByCategory(modules).map(({ category, items }) => (
              <div key={category} className="module-category">
                <div className="module-category-header">
                  <span className="module-category-name">{category}</span>
                  <span className="module-category-count">
                    {items.filter((m) => m.enabled).length} / {items.length} enabled
                  </span>
                </div>
                <div className="module-grid">
                  {items.map((mod) => (
                    <div
                      key={mod.key}
                      className={`module-card ${mod.enabled ? 'is-enabled' : 'is-disabled'}`}
                    >
                      <label className="module-card-toggle">
                        <input
                          type="checkbox"
                          checked={mod.enabled}
                          onChange={() => toggleModule(mod.key)}
                        />
                        <span className="module-card-name">{mod.name || formatModuleName(mod.key)}</span>
                      </label>
                      {mod.status && mod.status !== 'ga' && (
                        <span className={`module-card-status status-${mod.status}`}>{mod.status}</span>
                      )}
                      {mod.description && (
                        <p className="module-card-desc">
                          {mod.description.length > 110
                            ? mod.description.slice(0, 110).trimEnd() + '…'
                            : mod.description}
                        </p>
                      )}
                      <button
                        type="button"
                        className="module-card-details-btn"
                        onClick={() => setActiveModule(mod)}
                      >
                        Details →
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            ))}
            {activeModule && (
              <ModuleDetailDrawer
                module={activeModule}
                allModules={modules}
                onClose={() => setActiveModule(null)}
                onToggle={toggleModule}
              />
            )}
          </div>
        )}

        {/* Step 3: User Limit */}
        {step === 4 && (
          <div>
            <h3 style={{ marginBottom: 16 }}>Set User Limit</h3>
            <div className="form-group" style={{ maxWidth: 300 }}>
              <label>Maximum concurrent users</label>
              <input
                type="number"
                min="1"
                max="10000"
                value={userLimit}
                onChange={(e) => setUserLimit(parseInt(e.target.value, 10) || 1)}
              />
              <p className="text-sm text-muted mt-8">
                Default for {tier}: {currentTier?.userLimit} users
              </p>
            </div>
          </div>
        )}

        {/* Step 4: Expiry */}
        {step === 5 && (
          <div>
            <h3 style={{ marginBottom: 16 }}>Set License Duration</h3>
            <div className="radio-group" style={{ flexDirection: 'column' }}>
              {EXPIRY_OPTIONS.map((opt) => (
                <label
                  key={opt.value}
                  className={`radio-option ${expiryOption === opt.value ? 'selected' : ''}`}
                >
                  <input
                    type="radio"
                    name="expiry"
                    value={opt.value}
                    checked={expiryOption === opt.value}
                    onChange={() => setExpiryOption(opt.value)}
                  />
                  {opt.label}
                </label>
              ))}
            </div>
            {expiryOption === 'custom' && (
              <div className="form-group mt-16" style={{ maxWidth: 300 }}>
                <label>Custom Expiry Date</label>
                <input
                  type="date"
                  value={customDate}
                  onChange={(e) => setCustomDate(e.target.value)}
                  min={new Date().toISOString().split('T')[0]}
                />
              </div>
            )}
          </div>
        )}

        {/* Step 5: Deployment Type */}
        {step === 6 && (
          <div>
            <h3 style={{ marginBottom: 16 }}>Deployment Type</h3>
            <div className="radio-group">
              {[
                { value: 'saas', label: 'SaaS', desc: 'Cloud-hosted multi-tenant' },
                { value: 'dedicated', label: 'Dedicated', desc: 'Single-tenant cloud instance' },
                { value: 'on-premise', label: 'On-Premise', desc: 'Self-hosted by client' },
              ].map((opt) => (
                <label
                  key={opt.value}
                  className={`radio-option ${deploymentType === opt.value ? 'selected' : ''}`}
                  style={{ flex: '1 1 180px', flexDirection: 'column', alignItems: 'flex-start' }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <input
                      type="radio"
                      name="deployment"
                      value={opt.value}
                      checked={deploymentType === opt.value}
                      onChange={() => setDeploymentType(opt.value)}
                    />
                    <strong>{opt.label}</strong>
                  </div>
                  <span className="text-sm text-muted">{opt.desc}</span>
                </label>
              ))}
            </div>
          </div>
        )}

        {/* Step 6: White-Label & Region Lock */}
        {step === 7 && (
          <div>
            <h3 style={{ marginBottom: 16 }}>White-Label & Region Lock</h3>
            <p style={{ fontSize: 13, color: '#64748b', marginBottom: 16 }}>
              Configure white-label branding and region restrictions for code-transfer clients. Skip this step for standard SaaS licenses.
            </p>

            <div style={{ marginBottom: 20 }}>
              <label style={{ display: 'flex', alignItems: 'center', gap: 10, cursor: 'pointer', padding: '12px 16px', background: whiteLabelEnabled ? '#f0fdf4' : '#f8fafc', border: `2px solid ${whiteLabelEnabled ? '#22c55e' : '#e2e8f0'}`, borderRadius: 8 }}>
                <input type="checkbox" checked={whiteLabelEnabled} onChange={(e) => setWhiteLabelEnabled(e.target.checked)} style={{ width: 18, height: 18 }} />
                <div>
                  <div style={{ fontWeight: 600, fontSize: 14 }}>Enable White-Label License</div>
                  <div style={{ fontSize: 12, color: '#64748b' }}>Client will receive code transfer with custom branding and region restrictions</div>
                </div>
              </label>
            </div>

            {whiteLabelEnabled && (
              <div style={{ display: 'grid', gap: 16 }}>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16 }}>
                  <div>
                    <label style={{ display: 'block', fontSize: 13, fontWeight: 600, marginBottom: 4 }}>Brand Name</label>
                    <input type="text" value={brandName} onChange={(e) => setBrandName(e.target.value)} placeholder="e.g., TowerPro, FacilityHub" style={{ width: '100%', padding: '8px 12px', border: '1px solid #cbd5e1', borderRadius: 6, fontSize: 14 }} />
                  </div>
                  <div>
                    <label style={{ display: 'block', fontSize: 13, fontWeight: 600, marginBottom: 4 }}>Max Instances</label>
                    <input type="number" value={allowedInstanceCount} onChange={(e) => setAllowedInstanceCount(parseInt(e.target.value) || 1)} min="1" max="50" style={{ width: '100%', padding: '8px 12px', border: '1px solid #cbd5e1', borderRadius: 6, fontSize: 14 }} />
                    <div style={{ fontSize: 11, color: '#94a3b8', marginTop: 2 }}>How many server instances can run this license simultaneously</div>
                  </div>
                </div>

                <div>
                  <label style={{ display: 'flex', alignItems: 'center', gap: 8, cursor: 'pointer', marginBottom: 8 }}>
                    <input type="checkbox" checked={codeTransferred} onChange={(e) => setCodeTransferred(e.target.checked)} />
                    <span style={{ fontSize: 13, fontWeight: 600 }}>Code Transferred to Client</span>
                    <span style={{ fontSize: 11, color: '#94a3b8' }}>— Client has a copy of the source code</span>
                  </label>
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: 13, fontWeight: 600, marginBottom: 8 }}>Allowed Regions (Countries)</label>
                  <p style={{ fontSize: 12, color: '#64748b', marginBottom: 8 }}>
                    Select which countries this license is valid for. Leave empty for unrestricted. Data created outside these regions will trigger an alert.
                  </p>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                    {COUNTRY_OPTIONS.map((c) => {
                      const isSelected = allowedRegions.includes(c.code);
                      return (
                        <button key={c.code} type="button" onClick={() => setAllowedRegions(prev => isSelected ? prev.filter(r => r !== c.code) : [...prev, c.code])}
                          style={{ padding: '6px 12px', borderRadius: 20, fontSize: 12, fontWeight: 600, cursor: 'pointer', border: `2px solid ${isSelected ? '#0d9488' : '#e2e8f0'}`, background: isSelected ? '#f0fdfa' : '#ffffff', color: isSelected ? '#0d9488' : '#64748b', transition: 'all 0.15s' }}>
                          {c.code} — {c.name}
                        </button>
                      );
                    })}
                  </div>
                  {allowedRegions.length > 0 && (
                    <div style={{ marginTop: 8, fontSize: 12, color: '#0d9488', fontWeight: 600 }}>
                      Selected: {allowedRegions.join(', ')} ({allowedRegions.length} region{allowedRegions.length !== 1 ? 's' : ''})
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        )}

        {/* Step 7: Review */}
        {step === 8 && (
          <div>
            <h3 style={{ marginBottom: 16 }}>Review License Configuration</h3>
            <div className="review-summary">
              <div className="review-item">
                <span className="review-label">Client</span>
                <span className="review-value">
                  {selectedClientObj?.company || 'Unknown'} ({selectedClientObj?.name})
                </span>
              </div>
              <div className="review-item">
                <span className="review-label">Tier</span>
                <span className="review-value">{tier}</span>
              </div>
              <div className="review-item">
                <span className="review-label">Modules</span>
                <span className="review-value">{enabledModules.length} enabled</span>
              </div>
              <div className="review-item">
                <span className="review-label">User Limit</span>
                <span className="review-value">{userLimit}</span>
              </div>
              <div className="review-item">
                <span className="review-label">Duration</span>
                <span className="review-value">{expiryDisplay}</span>
              </div>
              <div className="review-item">
                <span className="review-label">Deployment</span>
                <span className="review-value" style={{ textTransform: 'capitalize' }}>{deploymentType}</span>
              </div>
              <div className="review-item">
                <span className="review-label">Est. Monthly Price</span>
                <span className="review-value">${estimatedPrice}/mo</span>
              </div>
              {whiteLabelEnabled && (
                <>
                  <div className="review-item" style={{ borderTop: '2px solid #e2e8f0', paddingTop: 8, marginTop: 8 }}>
                    <span className="review-label" style={{ color: '#7c3aed', fontWeight: 700 }}>White-Label</span>
                    <span className="review-value">Enabled</span>
                  </div>
                  <div className="review-item">
                    <span className="review-label">Brand Name</span>
                    <span className="review-value">{brandName || '(not set)'}</span>
                  </div>
                  <div className="review-item">
                    <span className="review-label">Code Transferred</span>
                    <span className="review-value">{codeTransferred ? 'Yes' : 'No'}</span>
                  </div>
                  <div className="review-item">
                    <span className="review-label">Allowed Regions</span>
                    <span className="review-value">{allowedRegions.length > 0 ? allowedRegions.join(', ') : 'Unrestricted'}</span>
                  </div>
                  <div className="review-item">
                    <span className="review-label">Max Instances</span>
                    <span className="review-value">{allowedInstanceCount}</span>
                  </div>
                </>
              )}
            </div>

            <div className="mt-16">
              <h4 style={{ marginBottom: 8, fontSize: 14 }}>Enabled Modules:</h4>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                {enabledModules.map((m) => (
                  <span key={m.key} className="badge badge-active" style={{ fontSize: 11 }}>
                    {formatModuleName(m.key)}
                  </span>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* Step 8: Done */}
        {step === 9 && result && (
          <div>
            <div className="alert alert-success">
              License generated successfully!
            </div>

            <div className="detail-field mb-16">
              <span className="detail-label">License ID</span>
              <span className="detail-value text-mono">{result.licenseId}</span>
            </div>

            <div className="detail-field mb-16">
              <span className="detail-label">License Key</span>
              <div className="key-display">
                <span className="key-text">{result.licenseKey}</span>
                <button
                  className="copy-btn"
                  onClick={() => copyToClipboard(result.licenseKey)}
                >
                  {copied ? 'Copied!' : 'Copy'}
                </button>
              </div>
            </div>

            <div className="detail-grid mb-24">
              <div className="detail-field">
                <span className="detail-label">Tier</span>
                <span className="detail-value">{result.tier}</span>
              </div>
              <div className="detail-field">
                <span className="detail-label">User Limit</span>
                <span className="detail-value">{result.userLimit}</span>
              </div>
              <div className="detail-field">
                <span className="detail-label">Modules Enabled</span>
                <span className="detail-value">{result.modules?.filter((m) => m.enabled).length || 0}</span>
              </div>
              <div className="detail-field">
                <span className="detail-label">Expires</span>
                <span className="detail-value">
                  {result.perpetual ? 'Perpetual' : result.expiresAt ? new Date(result.expiresAt).toLocaleDateString() : '-'}
                </span>
              </div>
            </div>

            <div style={{ display: 'flex', gap: 12 }}>
              <button
                className="btn btn-primary"
                onClick={() => navigate(`/licenses/${result._id}`)}
              >
                View License Details
              </button>
              <button
                className="btn btn-outline"
                onClick={() => {
                  setStep(0);
                  setResult(null);
                  setSelectedClient('');
                  setTier('Starter');
                  setExpiryOption('1y');
                  setCustomDate('');
                  setDeploymentType('saas');
                  setWhiteLabelEnabled(false);
                  setBrandName('');
                  setCodeTransferred(false);
                  setAllowedRegions([]);
                  setAllowedInstanceCount(1);
                }}
              >
                Generate Another
              </button>
              <button
                className="btn btn-outline"
                onClick={() => navigate('/licenses')}
              >
                All Licenses
              </button>
            </div>
          </div>
        )}

        {/* Navigation Buttons */}
        {step < 8 && (
          <div className="form-actions" style={{ marginTop: 24 }}>
            {step > 0 && (
              <button className="btn btn-outline" onClick={() => setStep(step - 1)}>
                Back
              </button>
            )}
            {step < 7 && (
              <button
                className="btn btn-primary"
                onClick={() => setStep(step + 1)}
                disabled={!canProceed()}
              >
                Next
              </button>
            )}
            {step === 8 && (
              <button
                className="btn btn-primary"
                onClick={handleGenerate}
                disabled={generating}
              >
                {generating ? 'Generating...' : 'Generate License'}
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
