import React, { useState, useEffect } from 'react';
import { useParams, Link } from 'react-router-dom';
import api from '../api';

function formatModuleName(key) {
  return key.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
}

function getStatus(license) {
  if (!license.isActive) return 'revoked';
  if (!license.perpetual && license.expiresAt && new Date(license.expiresAt) < new Date()) return 'expired';
  return 'active';
}

export default function LicenseDetail() {
  const { id } = useParams();
  const [license, setLicense] = useState(null);
  const [history, setHistory] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [actionMsg, setActionMsg] = useState('');
  const [copied, setCopied] = useState(false);
  const [showKey, setShowKey] = useState(false);
  const [showUpgrade, setShowUpgrade] = useState(false);
  const [newTier, setNewTier] = useState('');
  const [newUserLimit, setNewUserLimit] = useState('');
  const [showModuleEditor, setShowModuleEditor] = useState(false);

  useEffect(() => {
    loadLicense();
    // eslint-disable-next-line
  }, [id]);

  const loadLicense = async () => {
    try {
      const [licRes, histRes] = await Promise.all([
        api.get(`/licenses/${id}`),
        api.get(`/licenses/${id}/history`),
      ]);
      setLicense(licRes.data);
      setHistory(histRes.data.logs || histRes.data || []);
    } catch (err) {
      setError('Failed to load license details.');
    } finally {
      setLoading(false);
    }
  };

  const copyToClipboard = (text) => {
    navigator.clipboard.writeText(text).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    });
  };

  const handleAction = async (action) => {
    setActionMsg('');
    setError('');
    try {
      if (action === 'regenerate') {
        const res = await api.post(`/licenses/${id}/regenerate`);
        setActionMsg(`Key regenerated: ${res.data.licenseKey}`);
      } else if (action === 'revoke') {
        const reason = window.prompt('Revocation reason:');
        if (!reason) return;
        await api.post(`/licenses/${id}/revoke`, { reason });
        setActionMsg('License revoked.');
      } else if (action === 'reactivate') {
        await api.post(`/licenses/${id}/reactivate`);
        setActionMsg('License reactivated.');
      } else if (action === 'export') {
        const res = await api.post(`/licenses/${id}/export`);
        const blob = new Blob([JSON.stringify(res.data, null, 2)], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `${license.licenseId}.license`;
        a.click();
        URL.revokeObjectURL(url);
        setActionMsg('Offline license file exported.');
      }
      loadLicense();
    } catch (err) {
      setError(err.response?.data?.error || `Failed to ${action} license.`);
    }
  };

  const handleChangeTier = async () => {
    if (!newTier || newTier === license.tier) return;
    setError('');
    try {
      await api.put(`/licenses/${id}`, {
        tier: newTier,
        userLimit: newUserLimit ? parseInt(newUserLimit) : undefined,
      });
      setActionMsg(`License ${['Free', 'Starter', 'Professional', 'Enterprise'].indexOf(newTier) > ['Free', 'Starter', 'Professional', 'Enterprise'].indexOf(license.tier) ? 'upgraded' : 'downgraded'} to ${newTier}.`);
      setShowUpgrade(false);
      loadLicense();
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to change tier.');
    }
  };

  const handleToggleModule = async (moduleKey) => {
    const updatedModules = license.modules.map(m =>
      m.key === moduleKey ? { ...m, enabled: !m.enabled } : m
    );
    try {
      await api.put(`/licenses/${id}`, { modules: updatedModules });
      setActionMsg(`Module "${formatModuleName(moduleKey)}" ${updatedModules.find(m => m.key === moduleKey).enabled ? 'enabled' : 'disabled'}.`);
      loadLicense();
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to update module.');
    }
  };

  if (loading) return <div className="loading">Loading license...</div>;
  if (error && !license) return <div className="alert alert-error">{error}</div>;
  if (!license) return <div className="alert alert-error">License not found.</div>;

  const status = getStatus(license);
  const maskedKey = showKey
    ? license.licenseKey
    : license.licenseKey?.replace(/(.{10})(.*)(.{6})/, '$1' + '*'.repeat(Math.max(0, (license.licenseKey?.length || 0) - 16)) + '$3');

  return (
    <div>
      <div className="page-header">
        <div>
          <h1>License: {license.licenseId}</h1>
          <p>
            <span className={`badge badge-${license.tier?.toLowerCase()}`}>{license.tier}</span>
            {' '}
            <span className={`badge badge-${status}`}>{status}</span>
          </p>
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          {license.client && (
            <Link to={`/clients/${license.client._id || license.client}`} className="btn btn-outline">
              View Client
            </Link>
          )}
        </div>
      </div>

      {error && <div className="alert alert-error">{error}</div>}
      {actionMsg && <div className="alert alert-success">{actionMsg}</div>}

      {/* License Key */}
      <div className="card">
        <div className="card-header">
          <h3>License Key</h3>
          <button className="btn btn-sm btn-outline" onClick={() => setShowKey(!showKey)}>
            {showKey ? 'Hide' : 'Show'} Key
          </button>
        </div>
        <div className="key-display">
          <span className="key-text">{maskedKey}</span>
          <button className="copy-btn" onClick={() => copyToClipboard(license.licenseKey)}>
            {copied ? 'Copied!' : 'Copy'}
          </button>
        </div>
      </div>

      {/* License Details */}
      <div className="card">
        <div className="card-header">
          <h3>License Details</h3>
        </div>
        <div className="detail-grid">
          <div>
            <div className="detail-field">
              <span className="detail-label">Tier</span>
              <span className="detail-value">{license.tier}</span>
            </div>
            <div className="detail-field">
              <span className="detail-label">Status</span>
              <span className="detail-value">
                <span className={`badge badge-${status}`}>{status}</span>
              </span>
            </div>
            <div className="detail-field">
              <span className="detail-label">User Limit</span>
              <span className="detail-value">{license.userLimit}</span>
            </div>
            <div className="detail-field">
              <span className="detail-label">Deployment</span>
              <span className="detail-value" style={{ textTransform: 'capitalize' }}>
                {license.deploymentType || '-'}
              </span>
            </div>
            <div className="detail-field">
              <span className="detail-label">Version</span>
              <span className="detail-value">v{license.version || 1}</span>
            </div>
          </div>
          <div>
            <div className="detail-field">
              <span className="detail-label">Issued At</span>
              <span className="detail-value">
                {license.issuedAt ? new Date(license.issuedAt).toLocaleString() : '-'}
              </span>
            </div>
            <div className="detail-field">
              <span className="detail-label">Expires At</span>
              <span className="detail-value">
                {license.perpetual ? 'Perpetual' : license.expiresAt ? new Date(license.expiresAt).toLocaleString() : '-'}
              </span>
            </div>
            <div className="detail-field">
              <span className="detail-label">Last Validated</span>
              <span className="detail-value">
                {license.lastValidatedAt ? new Date(license.lastValidatedAt).toLocaleString() : 'Never'}
              </span>
            </div>
            <div className="detail-field">
              <span className="detail-label">Last Heartbeat</span>
              <span className="detail-value">
                {license.lastHeartbeatAt ? new Date(license.lastHeartbeatAt).toLocaleString() : 'Never'}
              </span>
            </div>
            {license.stripeSubscriptionId && (
              <div className="detail-field">
                <span className="detail-label">Stripe Subscription</span>
                <span className="detail-value text-mono">{license.stripeSubscriptionId}</span>
              </div>
            )}
          </div>
        </div>

        {/* Client Info */}
        {license.client && typeof license.client === 'object' && (
          <div style={{ marginTop: 16, padding: 12, background: '#F1F5F9', borderRadius: 6 }}>
            <span className="text-sm text-muted">Client: </span>
            <strong>{license.client.company}</strong> - {license.client.name} ({license.client.clientId})
          </div>
        )}

        {/* White-Label Info */}
        {license.whiteLabel?.enabled && (
          <div style={{ marginTop: 16, padding: 16, background: '#F5F3FF', borderRadius: 8, border: '1px solid #DDD6FE' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 12 }}>
              <span style={{ padding: '3px 10px', borderRadius: 4, fontSize: 11, fontWeight: 700, background: '#EDE9FE', color: '#6D28D9' }}>WHITE-LABEL</span>
              {license.whiteLabel.codeTransferred && (
                <span style={{ padding: '3px 10px', borderRadius: 4, fontSize: 11, fontWeight: 600, background: '#FEF3C7', color: '#92400E' }}>Code Transferred</span>
              )}
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
              <div><span style={{ fontSize: 12, color: '#6B7280' }}>Brand Name</span><div style={{ fontWeight: 600 }}>{license.whiteLabel.brandName || '—'}</div></div>
              <div><span style={{ fontSize: 12, color: '#6B7280' }}>Code Version</span><div style={{ fontWeight: 600 }}>{license.whiteLabel.codeVersion || '—'}</div></div>
              <div><span style={{ fontSize: 12, color: '#6B7280' }}>Allowed Regions</span><div style={{ fontWeight: 600 }}>{license.allowedRegions?.length > 0 ? license.allowedRegions.join(', ') : 'Unrestricted'}</div></div>
              <div><span style={{ fontSize: 12, color: '#6B7280' }}>Max Instances</span><div style={{ fontWeight: 600 }}>{license.allowedInstanceCount || '∞'}</div></div>
            </div>
            {(license.knownInstances || []).length > 0 && (
              <div style={{ marginTop: 12, borderTop: '1px solid #DDD6FE', paddingTop: 12 }}>
                <span style={{ fontSize: 12, fontWeight: 600, color: '#6D28D9' }}>Known Instances ({license.knownInstances.length})</span>
                <div style={{ marginTop: 6, display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                  {license.knownInstances.map((inst, i) => (
                    <span key={i} style={{
                      padding: '4px 10px', borderRadius: 4, fontSize: 11,
                      background: inst.status === 'authorized' ? '#D1FAE5' : inst.status === 'suspicious' ? '#FEE2E2' : '#F1F5F9',
                      color: inst.status === 'authorized' ? '#065F46' : inst.status === 'suspicious' ? '#DC2626' : '#64748B',
                    }}>
                      {inst.hostname || inst.fingerprint?.slice(0, 8)} ({inst.status})
                    </span>
                  ))}
                </div>
              </div>
            )}
            {(license.integrityAlerts || []).filter(a => !a.resolved).length > 0 && (
              <div style={{ marginTop: 12, padding: 10, background: '#FEF2F2', borderRadius: 6, border: '1px solid #FECACA' }}>
                <span style={{ fontSize: 12, fontWeight: 700, color: '#DC2626' }}>
                  {license.integrityAlerts.filter(a => !a.resolved).length} Active Alert(s)
                </span>
                {license.integrityAlerts.filter(a => !a.resolved).slice(0, 3).map((alert, i) => (
                  <div key={i} style={{ fontSize: 11, color: '#7F1D1D', marginTop: 4 }}>
                    [{alert.type?.replace('_', ' ')}] {alert.details}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Actions */}
        <div className="detail-actions">
          <button className="btn btn-sm btn-outline" onClick={() => handleAction('regenerate')}>
            Regenerate Key
          </button>
          <button className="btn btn-sm btn-primary" onClick={() => { setShowUpgrade(!showUpgrade); setNewTier(license.tier); setNewUserLimit(String(license.userLimit || '')); }}>
            Upgrade / Downgrade
          </button>
          {license.isActive ? (
            <button className="btn btn-sm btn-danger" onClick={() => handleAction('revoke')}>
              Revoke
            </button>
          ) : (
            <button className="btn btn-sm btn-primary" onClick={() => handleAction('reactivate')}>
              Reactivate
            </button>
          )}
          <button className="btn btn-sm btn-outline" onClick={() => handleAction('export')}>
            Export Offline (.license)
          </button>
        </div>

        {/* Upgrade/Downgrade Panel */}
        {showUpgrade && (
          <div style={{ marginTop: 16, padding: 16, background: '#EFF6FF', borderRadius: 8, border: '1px solid #BFDBFE' }}>
            <h4 style={{ margin: '0 0 12px', fontSize: 14, fontWeight: 600, color: '#1E40AF' }}>Change License Tier</h4>
            <p style={{ fontSize: 13, color: '#64748B', marginBottom: 12 }}>
              Current tier: <strong>{license.tier}</strong> ({license.modules?.filter(m => m.enabled).length} modules).
              Changing tier will regenerate all modules for the new tier.
            </p>
            <div style={{ display: 'flex', gap: 12, alignItems: 'flex-end', flexWrap: 'wrap' }}>
              <div>
                <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 4 }}>New Tier</label>
                <select value={newTier} onChange={(e) => setNewTier(e.target.value)}
                  style={{ padding: '8px 12px', borderRadius: 6, border: '1px solid #CBD5E1', fontSize: 14 }}>
                  {['Free', 'Starter', 'Professional', 'Enterprise'].map(t => (
                    <option key={t} value={t}>{t} {t === license.tier ? '(current)' : ''}</option>
                  ))}
                </select>
              </div>
              <div>
                <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 4 }}>User Limit</label>
                <input type="number" value={newUserLimit} onChange={(e) => setNewUserLimit(e.target.value)}
                  placeholder={String(license.userLimit || 10)}
                  style={{ padding: '8px 12px', borderRadius: 6, border: '1px solid #CBD5E1', fontSize: 14, width: 100 }} />
              </div>
              <button className="btn btn-sm btn-primary" onClick={handleChangeTier}
                disabled={newTier === license.tier && !newUserLimit}
                style={{ height: 38 }}>
                {['Free', 'Starter', 'Professional', 'Enterprise'].indexOf(newTier) > ['Free', 'Starter', 'Professional', 'Enterprise'].indexOf(license.tier) ? '⬆ Upgrade' : newTier === license.tier ? 'No Change' : '⬇ Downgrade'}
              </button>
              <button className="btn btn-sm btn-outline" onClick={() => setShowUpgrade(false)} style={{ height: 38 }}>
                Cancel
              </button>
            </div>
            {newTier !== license.tier && (
              <div style={{ marginTop: 12, padding: 10, background: newTier === 'Enterprise' || ['Free', 'Starter', 'Professional', 'Enterprise'].indexOf(newTier) > ['Free', 'Starter', 'Professional', 'Enterprise'].indexOf(license.tier) ? '#D1FAE5' : '#FEF3C7', borderRadius: 6, fontSize: 13 }}>
                {['Free', 'Starter', 'Professional', 'Enterprise'].indexOf(newTier) > ['Free', 'Starter', 'Professional', 'Enterprise'].indexOf(license.tier)
                  ? `⬆ Upgrading from ${license.tier} to ${newTier} — client will gain access to additional modules.`
                  : `⬇ Downgrading from ${license.tier} to ${newTier} — client will lose access to some modules.`
                }
              </div>
            )}
          </div>
        )}
      </div>

      {/* Modules */}
      <div className="card">
        <div className="card-header">
          <h3>Modules ({license.modules?.filter((m) => m.enabled).length || 0} / {license.modules?.length || 0} enabled)</h3>
          <button className="btn btn-sm btn-outline" onClick={() => setShowModuleEditor(!showModuleEditor)}>
            {showModuleEditor ? 'Done Editing' : 'Edit Modules'}
          </button>
        </div>
        {showModuleEditor && (
          <div style={{ padding: '8px 16px', background: '#FEF3C7', borderBottom: '1px solid #FDE68A', fontSize: 13 }}>
            ⚠ Click on any module to enable/disable it individually. Changes are saved immediately.
          </div>
        )}
        <div className="module-grid">
          {(license.modules || []).map((mod) => (
            <div
              key={mod.key}
              className="module-item"
              style={{
                opacity: mod.enabled ? 1 : 0.4,
                cursor: showModuleEditor ? 'pointer' : 'default',
                padding: '6px 10px',
                borderRadius: 6,
                border: showModuleEditor ? `1px solid ${mod.enabled ? '#86EFAC' : '#E2E8F0'}` : 'none',
                background: showModuleEditor ? (mod.enabled ? '#F0FDF4' : '#F8FAFC') : 'transparent',
                transition: 'all 0.15s',
              }}
              onClick={() => showModuleEditor && handleToggleModule(mod.key)}
              title={showModuleEditor ? `Click to ${mod.enabled ? 'disable' : 'enable'} ${formatModuleName(mod.key)}` : ''}
            >
              <span style={{ color: mod.enabled ? '#22C55E' : '#94A3B8', marginRight: 6 }}>
                {mod.enabled ? '\u2713' : '\u2717'}
              </span>
              <span className="module-name">{formatModuleName(mod.key)}</span>
            </div>
          ))}
        </div>
      </div>

      {/* Audit History */}
      <div className="card">
        <div className="card-header">
          <h3>Audit History</h3>
        </div>
        {history.length === 0 ? (
          <div className="empty-state">
            <p>No audit history available.</p>
          </div>
        ) : (
          <div className="table-wrapper">
            <table>
              <thead>
                <tr>
                  <th>Event</th>
                  <th>Details</th>
                  <th>IP Address</th>
                  <th>Date</th>
                </tr>
              </thead>
              <tbody>
                {history.map((entry, i) => (
                  <tr key={entry._id || i}>
                    <td>
                      <span className={`badge badge-${entry.event}`}>{entry.event}</span>
                    </td>
                    <td className="text-sm">
                      {entry.details ? JSON.stringify(entry.details) : '-'}
                    </td>
                    <td className="text-mono text-sm">{entry.ipAddress || '-'}</td>
                    <td className="text-sm text-muted">
                      {entry.timestamp ? new Date(entry.timestamp).toLocaleString() : '-'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
