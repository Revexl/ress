import React, { useState, useEffect, useCallback } from 'react';
import api from '../api';

const STATUS_COLORS = { healthy: '#10b981', at_risk: '#f59e0b', critical: '#ef4444' };
const STATUS_LABELS = { healthy: 'Healthy', at_risk: 'At Risk', critical: 'Critical' };
const TREND_ICONS = { improving: '↑', stable: '→', declining: '↓' };
const TREND_COLORS = { improving: '#10b981', stable: '#64748b', declining: '#ef4444' };

function HealthBar({ score, label }) {
  const color = score >= 70 ? '#10b981' : score >= 40 ? '#f59e0b' : '#ef4444';
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
      {label && <span style={{ fontSize: 12, color: '#64748b', width: 70 }}>{label}</span>}
      <div style={{ flex: 1, background: '#e2e8f0', borderRadius: 4, height: 8, minWidth: 60 }}>
        <div style={{ width: `${score}%`, background: color, borderRadius: 4, height: 8, transition: 'width 0.3s' }} />
      </div>
      <span style={{ fontSize: 12, fontWeight: 600, color, width: 30, textAlign: 'right' }}>{score}</span>
    </div>
  );
}

export default function CustomerHealth() {
  const [data, setData] = useState({ summary: {}, scores: [] });
  const [loading, setLoading] = useState(true);
  const [recalculating, setRecalculating] = useState(false);
  const [filter, setFilter] = useState('all');
  const [sortBy, setSortBy] = useState('overall');

  const load = useCallback(async () => {
    try {
      const res = await api.get('/customer-health/scores');
      setData(res.data || { summary: {}, scores: [] });
    } catch {
      setData({ summary: {}, scores: [] });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const handleRecalculate = async () => {
    setRecalculating(true);
    try {
      await api.post('/customer-health/recalculate');
      await load();
    } catch { /* ignore */ }
    setRecalculating(false);
  };

  const filtered = data.scores.filter(s => filter === 'all' || s.status === filter);
  const sorted = [...filtered].sort((a, b) => {
    if (sortBy === 'overall') return a.overall - b.overall;
    if (sortBy === 'name') return (a.clientName || '').localeCompare(b.clientName || '');
    return 0;
  });

  const { summary } = data;

  return (
    <div>
      <div className="page-header">
        <div>
          <h1>Customer Health</h1>
          <p className="page-subtitle">Health scoring across all clients</p>
        </div>
        <button className="btn btn-primary" onClick={handleRecalculate} disabled={recalculating}>
          {recalculating ? 'Recalculating...' : 'Recalculate Scores'}
        </button>
      </div>

      {/* Summary Cards */}
      <div className="stats-row" style={{ marginBottom: 24 }}>
        <div className="stat-card stat-card-green" onClick={() => setFilter('healthy')} style={{ cursor: 'pointer' }}>
          <div className="stat-label">Healthy</div>
          <div className="stat-value">{summary?.healthy || 0}</div>
        </div>
        <div className="stat-card stat-card-orange" onClick={() => setFilter('at_risk')} style={{ cursor: 'pointer' }}>
          <div className="stat-label">At Risk</div>
          <div className="stat-value">{summary?.at_risk || 0}</div>
        </div>
        <div className="stat-card stat-card-red" onClick={() => setFilter('critical')} style={{ cursor: 'pointer' }}>
          <div className="stat-label">Critical</div>
          <div className="stat-value">{summary?.critical || 0}</div>
        </div>
        <div className="stat-card" style={{ borderLeft: '4px solid #3b82f6', cursor: 'pointer' }} onClick={() => setFilter('all')}>
          <div className="stat-label">Avg Score</div>
          <div className="stat-value">{summary?.averageScore || 0}</div>
        </div>
      </div>

      {/* Filters */}
      <div style={{ display: 'flex', gap: 12, marginBottom: 16, alignItems: 'center' }}>
        <span style={{ fontSize: 14, color: '#64748b' }}>Filter:</span>
        {['all', 'healthy', 'at_risk', 'critical'].map(f => (
          <button key={f} className={`btn btn-sm ${filter === f ? 'btn-primary' : 'btn-outline'}`}
            onClick={() => setFilter(f)} style={{ fontSize: 13, padding: '4px 12px' }}>
            {f === 'all' ? 'All' : STATUS_LABELS[f]}
          </button>
        ))}
        <span style={{ marginLeft: 'auto', fontSize: 14, color: '#64748b' }}>Sort:</span>
        <select value={sortBy} onChange={e => setSortBy(e.target.value)}
          style={{ fontSize: 13, padding: '4px 8px', borderRadius: 6, border: '1px solid #cbd5e1' }}>
          <option value="overall">Score (Low → High)</option>
          <option value="name">Client Name</option>
        </select>
      </div>

      {/* Client Health Table */}
      {loading ? (
        <p>Loading...</p>
      ) : sorted.length === 0 ? (
        <div className="empty-state">
          <p>No clients found. Click "Recalculate Scores" to generate health data.</p>
        </div>
      ) : (
        <table className="data-table">
          <thead>
            <tr>
              <th>Client</th>
              <th>Overall</th>
              <th>Heartbeat</th>
              <th>Utilization</th>
              <th>Renewal</th>
              <th>Growth</th>
              <th>Status</th>
              <th>Trend</th>
            </tr>
          </thead>
          <tbody>
            {sorted.map((client, i) => (
              <tr key={i}>
                <td>
                  <strong>{client.clientName}</strong>
                  {client.clientCode && <span style={{ display: 'block', fontSize: 12, color: '#94a3b8' }}>{client.clientCode}</span>}
                </td>
                <td>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <div style={{
                      width: 36, height: 36, borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center',
                      background: client.overall >= 70 ? '#d1fae5' : client.overall >= 40 ? '#fef3c7' : '#fee2e2',
                      color: client.overall >= 70 ? '#059669' : client.overall >= 40 ? '#d97706' : '#dc2626',
                      fontWeight: 700, fontSize: 14,
                    }}>
                      {client.overall}
                    </div>
                  </div>
                </td>
                <td><HealthBar score={client.scores?.heartbeat || 0} /></td>
                <td><HealthBar score={client.scores?.utilization || 0} /></td>
                <td><HealthBar score={client.scores?.renewal || 0} /></td>
                <td><HealthBar score={client.scores?.growth || 0} /></td>
                <td>
                  <span className="badge" style={{
                    background: STATUS_COLORS[client.status] + '20',
                    color: STATUS_COLORS[client.status],
                    padding: '3px 10px', borderRadius: 12, fontSize: 12, fontWeight: 600,
                  }}>
                    {STATUS_LABELS[client.status] || client.status}
                  </span>
                </td>
                <td>
                  <span style={{ color: TREND_COLORS[client.trend], fontWeight: 600, fontSize: 16 }}>
                    {TREND_ICONS[client.trend] || '→'}
                  </span>
                  <span style={{ fontSize: 12, color: '#64748b', marginLeft: 4 }}>{client.trend}</span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}
