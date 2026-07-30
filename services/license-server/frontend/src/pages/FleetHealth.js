import React, { useState, useEffect, useCallback } from 'react';
import api from '../api';

const STATUS_COLORS = { online: '#10b981', idle: '#f59e0b', offline: '#ef4444', 'no-heartbeat': '#94a3b8', unknown: '#94a3b8' };
const STATUS_BG = { online: 'bg-green-100 text-green-700', idle: 'bg-yellow-100 text-yellow-700', offline: 'bg-red-100 text-red-700', 'no-heartbeat': 'bg-neutral-100 text-neutral-600', unknown: 'bg-neutral-100 text-neutral-600' };
const TIER_COLORS = { Free: 'bg-gray-100 text-gray-700', Starter: 'bg-blue-100 text-blue-700', Professional: 'bg-yellow-100 text-yellow-700', Enterprise: 'bg-purple-100 text-purple-700' };

export default function FleetHealth() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState('all');

  const load = useCallback(async () => {
    try { const res = await api.get('/fleet/health'); setData(res.data); }
    catch { setData(null); }
    setLoading(false);
  }, []);

  useEffect(() => { load(); }, [load]);

  if (loading) return <div className="loading">Loading fleet health...</div>;

  const s = data?.summary || {};
  const fleet = (data?.fleet || []).filter(f =>
    filter === 'all' || f.status === filter || (filter === 'expiring' && f.daysUntilExpiry !== null && f.daysUntilExpiry <= 30 && f.daysUntilExpiry > 0)
  );

  return (
    <div>
      <div className="page-header">
        <div>
          <h1>Fleet Health</h1>
          <p className="page-subtitle">All deployed Ancorh instances across clients</p>
        </div>
        <button className="btn btn-primary" onClick={load}>Refresh</button>
      </div>

      {/* Summary Cards */}
      <div className="stats-row" style={{ marginBottom: 24 }}>
        <div className="stat-card stat-card-teal" onClick={() => setFilter('all')} style={{ cursor: 'pointer' }}>
          <div className="stat-label">Total Clients</div>
          <div className="stat-value">{s.totalClients || 0}</div>
        </div>
        <div className="stat-card stat-card-green" onClick={() => setFilter('online')} style={{ cursor: 'pointer' }}>
          <div className="stat-label">Online</div>
          <div className="stat-value">{s.online || 0}</div>
        </div>
        <div className="stat-card stat-card-orange" onClick={() => setFilter('idle')} style={{ cursor: 'pointer' }}>
          <div className="stat-label">Idle</div>
          <div className="stat-value">{s.idle || 0}</div>
        </div>
        <div className="stat-card stat-card-red" onClick={() => setFilter('offline')} style={{ cursor: 'pointer' }}>
          <div className="stat-label">Offline / No Heartbeat</div>
          <div className="stat-value">{s.offline || 0}</div>
        </div>
      </div>

      {/* Alerts */}
      {(s.expiringIn30d > 0 || s.expired > 0) && (
        <div style={{ padding: '12px 16px', background: '#fef3c7', borderRadius: 8, marginBottom: 20, border: '1px solid #fde68a', fontSize: 14 }}>
          {s.expiringIn30d > 0 && <span style={{ marginRight: 20 }}>⚠️ <strong>{s.expiringIn30d}</strong> license(s) expiring within 30 days</span>}
          {s.expired > 0 && <span>🔴 <strong>{s.expired}</strong> license(s) expired</span>}
        </div>
      )}

      {/* Distribution */}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 20, marginBottom: 24 }}>
        <div className="card" style={{ padding: 16 }}>
          <h3 style={{ marginTop: 0, marginBottom: 12, fontSize: 14, fontWeight: 600 }}>By Tier</h3>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            {Object.entries(s.byTier || {}).map(([tier, count]) => (
              <span key={tier} style={{ padding: '4px 12px', borderRadius: 16, fontSize: 13, fontWeight: 600, background: '#f1f5f9' }}>
                {tier}: {count}
              </span>
            ))}
          </div>
        </div>
        <div className="card" style={{ padding: 16 }}>
          <h3 style={{ marginTop: 0, marginBottom: 12, fontSize: 14, fontWeight: 600 }}>By Deployment</h3>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            {Object.entries(s.byDeployment || {}).map(([type, count]) => (
              <span key={type} style={{ padding: '4px 12px', borderRadius: 16, fontSize: 13, fontWeight: 600, background: '#f1f5f9' }}>
                {type}: {count}
              </span>
            ))}
          </div>
        </div>
      </div>

      {/* Fleet Table */}
      {fleet.length === 0 ? (
        <div className="empty-state"><p>No clients match the filter.</p></div>
      ) : (
        <table className="data-table">
          <thead>
            <tr>
              <th>Client</th>
              <th>Status</th>
              <th>Tier</th>
              <th>Modules</th>
              <th>Users</th>
              <th>Version</th>
              <th>Deployment</th>
              <th>Last Heartbeat</th>
              <th>Expiry</th>
            </tr>
          </thead>
          <tbody>
            {fleet.map((f, i) => (
              <tr key={i} style={f.daysUntilExpiry !== null && f.daysUntilExpiry <= 0 ? { background: '#fef2f2' } : {}}>
                <td>
                  <strong>{f.company}</strong>
                  <span style={{ display: 'block', fontSize: 11, color: '#94a3b8' }}>{f.clientId}</span>
                </td>
                <td>
                  <span style={{
                    display: 'inline-flex', alignItems: 'center', gap: 4,
                    padding: '2px 10px', borderRadius: 12, fontSize: 11, fontWeight: 600,
                    background: STATUS_COLORS[f.status] + '20', color: STATUS_COLORS[f.status],
                  }}>
                    <span style={{ width: 6, height: 6, borderRadius: '50%', background: STATUS_COLORS[f.status] }} />
                    {f.status}
                  </span>
                </td>
                <td><span className={`badge ${TIER_COLORS[f.tier] || ''}`} style={{ padding: '2px 8px', borderRadius: 4, fontSize: 11 }}>{f.tier}</span></td>
                <td style={{ fontSize: 12 }}>{f.modules}/{f.totalModules}</td>
                <td style={{ fontSize: 12 }}>{f.userLimit}</td>
                <td style={{ fontSize: 12, fontFamily: 'monospace' }}>{f.version}</td>
                <td style={{ fontSize: 12 }}>{f.deploymentType}</td>
                <td style={{ fontSize: 11, color: '#64748b' }}>{f.lastHeartbeat ? timeAgo(f.lastHeartbeat) : 'Never'}</td>
                <td>
                  {f.daysUntilExpiry !== null ? (
                    <span style={{ fontSize: 12, fontWeight: 600, color: f.daysUntilExpiry <= 0 ? '#dc2626' : f.daysUntilExpiry <= 30 ? '#f59e0b' : '#10b981' }}>
                      {f.daysUntilExpiry <= 0 ? 'EXPIRED' : `${f.daysUntilExpiry}d`}
                    </span>
                  ) : <span style={{ fontSize: 11, color: '#94a3b8' }}>Perpetual</span>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      {/* Recent Activity */}
      {(data?.recentActivity || []).length > 0 && (
        <div style={{ marginTop: 24 }}>
          <h3 style={{ fontSize: 16, fontWeight: 600, marginBottom: 12 }}>Recent Fleet Activity</h3>
          <table className="data-table">
            <thead><tr><th>Event</th><th>Client</th><th>Details</th><th>Date</th></tr></thead>
            <tbody>
              {data.recentActivity.slice(0, 10).map((a, i) => (
                <tr key={i}>
                  <td><span className={`badge badge-${a.event}`}>{a.event}</span></td>
                  <td style={{ fontSize: 12 }}>{a.client?.company || a.client?.clientId || '—'}</td>
                  <td style={{ fontSize: 11 }}>{a.details ? JSON.stringify(a.details).slice(0, 60) : '—'}</td>
                  <td style={{ fontSize: 11, color: '#64748b' }}>{a.timestamp ? new Date(a.timestamp).toLocaleString() : '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

function timeAgo(date) {
  const mins = Math.floor((Date.now() - new Date(date).getTime()) / 60000);
  if (mins < 1) return 'Just now';
  if (mins < 60) return `${mins}m ago`;
  if (mins < 1440) return `${Math.floor(mins / 60)}h ago`;
  return `${Math.floor(mins / 1440)}d ago`;
}
