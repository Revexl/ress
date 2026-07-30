import React, { useState, useEffect } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import api from '../api';

const TIERS = ['Free', 'Starter', 'Professional', 'Enterprise'];

const TIER_DEFAULTS = {
  Free: { userLimit: 5, price: 0 },
  Starter: { userLimit: 25, price: 49 },
  Professional: { userLimit: 100, price: 199 },
  Enterprise: { userLimit: 500, price: 499 },
};

const DEFAULT_MODULES = {
  Free: ['core', 'dashboard', 'basic_reports', 'user_management', 'notifications'],
  Starter: [
    'core', 'dashboard', 'basic_reports', 'advanced_reports', 'user_management',
    'notifications', 'email_integration', 'calendar', 'file_storage', 'api_access',
    'custom_fields', 'import_export', 'audit_trail',
  ],
  Professional: [
    'core', 'dashboard', 'basic_reports', 'advanced_reports', 'user_management',
    'notifications', 'email_integration', 'calendar', 'file_storage', 'api_access',
    'custom_fields', 'import_export', 'audit_trail', 'workflow_automation', 'crm',
    'project_management', 'time_tracking', 'invoicing', 'budgeting', 'inventory',
    'purchase_orders', 'sales_pipeline', 'lead_scoring', 'marketing_automation',
    'sms_integration', 'webhooks', 'sso', 'two_factor_auth', 'role_based_access',
    'data_encryption', 'backup_restore', 'multi_currency', 'multi_language',
    'custom_branding', 'white_label', 'sandbox_environment', 'version_control',
    'approval_workflows', 'document_management', 'e_signatures', 'compliance_reports',
    'kpi_dashboards', 'forecasting', 'resource_planning', 'gantt_charts',
    'kanban_boards', 'sprint_management', 'bug_tracking', 'release_management',
    'ci_cd_integration', 'performance_monitoring',
  ],
  Enterprise: [
    'core', 'dashboard', 'basic_reports', 'advanced_reports', 'user_management',
    'notifications', 'email_integration', 'calendar', 'file_storage', 'api_access',
    'custom_fields', 'import_export', 'audit_trail', 'workflow_automation', 'crm',
    'project_management', 'time_tracking', 'invoicing', 'budgeting', 'inventory',
    'purchase_orders', 'sales_pipeline', 'lead_scoring', 'marketing_automation',
    'sms_integration', 'webhooks', 'sso', 'two_factor_auth', 'role_based_access',
    'data_encryption', 'backup_restore', 'multi_currency', 'multi_language',
    'custom_branding', 'white_label', 'sandbox_environment', 'version_control',
    'approval_workflows', 'document_management', 'e_signatures', 'compliance_reports',
    'kpi_dashboards', 'forecasting', 'resource_planning', 'gantt_charts',
    'kanban_boards', 'sprint_management', 'bug_tracking', 'release_management',
    'ci_cd_integration', 'performance_monitoring', 'ai_insights', 'machine_learning',
    'predictive_analytics', 'custom_ml_models', 'data_lake', 'real_time_streaming',
    'edge_computing', 'iot_integration', 'blockchain_audit', 'quantum_ready',
    'disaster_recovery', 'geo_redundancy', 'dedicated_support', 'sla_management',
    'custom_integrations', 'on_premise_deploy', 'air_gap_support', 'hipaa_compliance',
  ],
};

const EXPIRY_OPTIONS = [
  { label: '1 Year', value: '1y' },
  { label: '2 Years', value: '2y' },
  { label: '3 Years', value: '3y' },
  { label: 'Perpetual', value: 'perpetual' },
  { label: 'Custom Date', value: 'custom' },
];

const STEP_LABELS = [
  'Client',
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
  const [loading, setLoading] = useState(true);
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState(null);
  const [copied, setCopied] = useState(false);

  // Wizard form state
  const [selectedClient, setSelectedClient] = useState(preselectedClientId);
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

  useEffect(() => {
    loadClients();
  }, []);

  useEffect(() => {
    // Auto-populate modules and user limit when tier changes
    const tierModules = DEFAULT_MODULES[tier] || [];
    setModules(tierModules.map((key) => ({ key, enabled: true })));
    setUserLimit(TIER_DEFAULTS[tier]?.userLimit || 10);
  }, [tier]);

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
      setStep(8); // Done step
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
  const enabledModules = modules.filter((m) => m.enabled);
  const estimatedPrice = TIER_DEFAULTS[tier]?.price || 0;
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

        {/* Step 1: Choose Tier */}
        {step === 1 && (
          <div>
            <h3 style={{ marginBottom: 16 }}>Choose License Tier</h3>
            <div className="radio-group">
              {TIERS.map((t) => (
                <label
                  key={t}
                  className={`radio-option ${tier === t ? 'selected' : ''}`}
                  style={{ flex: '1 1 200px', flexDirection: 'column', alignItems: 'flex-start' }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <input
                      type="radio"
                      name="tier"
                      value={t}
                      checked={tier === t}
                      onChange={() => setTier(t)}
                    />
                    <strong>{t}</strong>
                  </div>
                  <span className="text-sm text-muted" style={{ marginTop: 4 }}>
                    {DEFAULT_MODULES[t].length} modules | {TIER_DEFAULTS[t].userLimit} users | ${TIER_DEFAULTS[t].price}/mo
                  </span>
                </label>
              ))}
            </div>
          </div>
        )}

        {/* Step 2: Modules */}
        {step === 2 && (
          <div>
            <h3 style={{ marginBottom: 4 }}>Configure Modules</h3>
            <p className="text-sm text-muted mb-16">
              {enabledModules.length} of {modules.length} modules enabled for {tier} tier
            </p>
            <div className="module-grid">
              {modules.map((mod) => (
                <label key={mod.key} className="module-item">
                  <input
                    type="checkbox"
                    checked={mod.enabled}
                    onChange={() => toggleModule(mod.key)}
                  />
                  <span className="module-name">{formatModuleName(mod.key)}</span>
                </label>
              ))}
            </div>
          </div>
        )}

        {/* Step 3: User Limit */}
        {step === 3 && (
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
                Default for {tier}: {TIER_DEFAULTS[tier]?.userLimit} users
              </p>
            </div>
          </div>
        )}

        {/* Step 4: Expiry */}
        {step === 4 && (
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
        {step === 5 && (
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
        {step === 6 && (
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
        {step === 7 && (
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
        {step === 8 && result && (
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
            {step === 7 && (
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
