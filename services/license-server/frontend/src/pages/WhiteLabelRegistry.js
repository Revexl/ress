import React, { useState, useEffect, useCallback } from 'react';
import api from '../api';

export default function WhiteLabelRegistry() {
  const [licenses, setLicenses] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState(null);

  const load = useCallback(async () => {
    try {
      const res = await api.get('/licenses?limit=100');
      setLicenses((res.data.licenses || []).filter(l => l.whiteLabel?.enabled || (l.knownInstances && l.knownInstances.length > 0) || (l.allowedRegions && l.allowedRegions.length > 0)));
    } catch { setLicenses([]); }
    setLoading(false);
  }, []);

  useEffect(() => { load(); }, [load]);

  const unresolvedAlerts = (lic) => (lic.integrityAlerts || []).filter(a => !a.resolved).length;
  const activeInstances = (lic) => (lic.knownInstances || []).filter(i => i.status !== 'blocked').length;

  const timeAgo = (d) => {
    if (!d) return 'Never';
    const m = Math.floor((Date.now() - new Date(d).getTime()) / 60000);
    if (m < 60) return `${m}m ago`;
    if (m < 1440) return `${Math.floor(m / 60)}h ago`;
    return `${Math.floor(m / 1440)}d ago`;
  };

  return (
    <div>
      <div className="page-header">
        <div>
          <h1>White-Label & Instance Registry</h1>
          <p className="page-subtitle">Track white-label deployments, region compliance, and instance integrity</p>
        </div>
        <button className="btn btn-primary" onClick={load}>Refresh</button>
      </div>

      {/* Summary */}
      <div className="stats-row" style={{ marginBottom: 24 }}>
        <div className="stat-card stat-card-teal">
          <div className="stat-label">White-Label Clients</div>
          <div className="stat-value">{licenses.filter(l => l.whiteLabel?.enabled).length}</div>
        </div>
        <div className="stat-card stat-card-blue">
          <div className="stat-label">Total Instances</div>
          <div className="stat-value">{licenses.reduce((s, l) => s + (l.knownInstances?.length || 0), 0)}</div>
        </div>
        <div className="stat-card stat-card-orange">
          <div className="stat-label">Region-Locked</div>
          <div className="stat-value">{licenses.filter(l => l.allowedRegions?.length > 0).length}</div>
        </div>
        <div className="stat-card stat-card-red">
          <div className="stat-label">Active Alerts</div>
          <div className="stat-value">{licenses.reduce((s, l) => s + unresolvedAlerts(l), 0)}</div>
        </div>
      </div>

      {loading ? <p>Loading...</p> : licenses.length === 0 ? (
        <div className="empty-state">
          <p>No white-label or region-locked licenses found.</p>
          <p style={{ fontSize: 13, color: '#94a3b8' }}>Edit a license to enable white-label settings, set allowed regions, or configure instance limits.</p>
        </div>
      ) : (
        <div style={{ display: 'grid', gap: 16 }}>
          {licenses.map(lic => (
            <div key={lic._id} className="card" style={{ padding: 20, cursor: 'pointer', border: unresolvedAlerts(lic) > 0 ? '2px solid #ef4444' : '1px solid #e2e8f0' }} onClick={() => setSelected(selected === lic._id ? null : lic._id)}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4 }}>
                    <strong style={{ fontSize: 16 }}>{lic.whiteLabel?.brandName || lic.client?.company || lic.licenseId}</strong>
                    {lic.whiteLabel?.enabled && <span style={{ padding: '2px 8px', borderRadius: 4, fontSize: 11, background: '#ddd6fe', color: '#6d28d9' }}>White-Label</span>}
                    <span style={{ padding: '2px 8px', borderRadius: 4, fontSize: 11, background: '#e0f2fe', color: '#0369a1' }}>{lic.tier}</span>
                    {unresolvedAlerts(lic) > 0 && <span style={{ padding: '2px 8px', borderRadius: 4, fontSize: 11, background: '#fee2e2', color: '#dc2626', fontWeight: 600 }}>{unresolvedAlerts(lic)} alert(s)</span>}
                  </div>
                  <div style={{ fontSize: 12, color: '#64748b' }}>
                    {lic.client?.company && <span>Client: {lic.client.company} &middot; </span>}
                    Instances: {activeInstances(lic)}/{lic.allowedInstanceCount || '∞'} &middot;
                    Regions: {lic.allowedRegions?.length > 0 ? lic.allowedRegions.join(', ') : 'Unrestricted'} &middot;
                    Key: {lic.licenseKey?.slice(0, 16)}...
                  </div>
                </div>
                <div style={{ textAlign: 'right', fontSize: 12, color: '#94a3b8' }}>
                  {lic.whiteLabel?.codeTransferred && <div style={{ color: '#f59e0b', fontWeight: 600 }}>Code Transferred</div>}
                  {lic.whiteLabel?.codeVersion && <div>v{lic.whiteLabel.codeVersion}</div>}
                </div>
              </div>

              {selected === lic._id && (
                <div style={{ marginTop: 16, borderTop: '1px solid #e2e8f0', paddingTop: 16 }}>
                  {/* Instances */}
                  {(lic.knownInstances || []).length > 0 && (
                    <div style={{ marginBottom: 16 }}>
                      <h4 style={{ fontSize: 14, fontWeight: 600, marginBottom: 8 }}>Known Instances ({lic.knownInstances.length})</h4>
                      <table className="data-table" style={{ fontSize: 12 }}>
                        <thead><tr><th>Hostname</th><th>Fingerprint</th><th>IP</th><th>Version</th><th>Status</th><th>Last Seen</th></tr></thead>
                        <tbody>
                          {lic.knownInstances.map((inst, i) => (
                            <tr key={i} style={{ background: inst.status === 'suspicious' ? '#fef2f2' : inst.status === 'blocked' ? '#fef2f2' : 'transparent' }}>
                              <td style={{ fontWeight: 600 }}>{inst.hostname || '—'}</td>
                              <td style={{ fontFamily: 'monospace', fontSize: 10 }}>{inst.fingerprint?.slice(0, 16)}...</td>
                              <td>{inst.ipAddress || '—'}</td>
                              <td>{inst.version || '—'}</td>
                              <td><span style={{
                                padding: '2px 8px', borderRadius: 4, fontSize: 10, fontWeight: 600,
                                background: inst.status === 'authorized' ? '#d1fae5' : inst.status === 'suspicious' ? '#fee2e2' : '#fef3c7',
                                color: inst.status === 'authorized' ? '#065f46' : inst.status === 'suspicious' ? '#dc2626' : '#92400e',
                              }}>{inst.status}</span></td>
                              <td style={{ color: '#94a3b8' }}>{timeAgo(inst.lastSeen)}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}

                  {/* Integrity Alerts */}
                  {(lic.integrityAlerts || []).length > 0 && (
                    <div>
                      <h4 style={{ fontSize: 14, fontWeight: 600, marginBottom: 8, color: '#dc2626' }}>Integrity Alerts ({lic.integrityAlerts.length})</h4>
                      {lic.integrityAlerts.slice(0, 10).map((alert, i) => (
                        <div key={i} style={{
                          padding: 10, marginBottom: 6, borderRadius: 6, fontSize: 12,
                          background: alert.resolved ? '#f0fdf4' : alert.type === 'tamper' ? '#fef2f2' : alert.type === 'region_violation' ? '#fffbeb' : '#f1f5f9',
                          border: `1px solid ${alert.resolved ? '#bbf7d0' : alert.type === 'tamper' ? '#fecaca' : '#fde68a'}`,
                        }}>
                          <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                            <strong style={{ textTransform: 'uppercase', fontSize: 10, color: alert.type === 'tamper' ? '#dc2626' : alert.type === 'region_violation' ? '#d97706' : '#6366f1' }}>
                              {alert.type?.replace('_', ' ')}
                            </strong>
                            <span style={{ fontSize: 10, color: '#94a3b8' }}>{alert.timestamp ? new Date(alert.timestamp).toLocaleString() : '—'}</span>
                          </div>
                          <div style={{ marginTop: 4 }}>{alert.details}</div>
                          {alert.fingerprint && <div style={{ fontSize: 10, color: '#94a3b8', marginTop: 2 }}>Fingerprint: {alert.fingerprint?.slice(0, 16)}...</div>}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
