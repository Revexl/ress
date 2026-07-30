import React, { useState, useEffect, useCallback } from 'react';
import api from '../api';

export default function HeartbeatMonitor() {
  const [heartbeats, setHeartbeats] = useState([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    try {
      const res = await api.get('/heartbeats');
      setHeartbeats(res.data || []);
    } catch {
      setHeartbeats([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const getStatusBadge = (lastSeen) => {
    if (!lastSeen) return <span className="badge badge-gray">Unknown</span>;
    const diff = (Date.now() - new Date(lastSeen).getTime()) / 1000 / 60;
    if (diff < 120) return <span className="badge badge-green">Online</span>;
    if (diff < 1440) return <span className="badge badge-orange">Idle</span>;
    return <span className="badge badge-red">Offline</span>;
  };

  const timeAgo = (date) => {
    if (!date) return 'Never';
    const mins = Math.floor((Date.now() - new Date(date).getTime()) / 60000);
    if (mins < 1) return 'Just now';
    if (mins < 60) return `${mins}m ago`;
    if (mins < 1440) return `${Math.floor(mins / 60)}h ago`;
    return `${Math.floor(mins / 1440)}d ago`;
  };

  return (
    <div>
      <div className="page-header">
        <div>
          <h1>Instance Health Monitor</h1>
          <p className="page-subtitle">Real-time heartbeat tracking from all Ancorh instances</p>
        </div>
        <button className="btn btn-primary" onClick={load}>Refresh</button>
      </div>

      <div className="stats-row" style={{ marginBottom: 24 }}>
        <div className="stat-card stat-card-green">
          <div className="stat-label">Online</div>
          <div className="stat-value">{heartbeats.filter(h => {
            const diff = (Date.now() - new Date(h.lastSeen).getTime()) / 60000;
            return diff < 120;
          }).length}</div>
        </div>
        <div className="stat-card stat-card-orange">
          <div className="stat-label">Idle</div>
          <div className="stat-value">{heartbeats.filter(h => {
            const diff = (Date.now() - new Date(h.lastSeen).getTime()) / 60000;
            return diff >= 120 && diff < 1440;
          }).length}</div>
        </div>
        <div className="stat-card stat-card-red">
          <div className="stat-label">Offline</div>
          <div className="stat-value">{heartbeats.filter(h => {
            const diff = (Date.now() - new Date(h.lastSeen).getTime()) / 60000;
            return diff >= 1440;
          }).length}</div>
        </div>
      </div>

      {loading ? (
        <p>Loading...</p>
      ) : heartbeats.length === 0 ? (
        <div className="empty-state">
          <p>No heartbeats received yet.</p>
          <p style={{ color: '#64748b', fontSize: 14 }}>
            Ancorh instances send heartbeats automatically once configured with a license key.
          </p>
        </div>
      ) : (
        <table className="data-table">
          <thead>
            <tr>
              <th>Instance ID</th>
              <th>License Key</th>
              <th>Version</th>
              <th>Status</th>
              <th>Last Seen</th>
              <th>IP Address</th>
              <th>Uptime</th>
            </tr>
          </thead>
          <tbody>
            {heartbeats.map((hb, i) => (
              <tr key={i}>
                <td><strong>{hb.instanceId || 'N/A'}</strong></td>
                <td><code style={{ fontSize: 12 }}>{(hb.licenseKey || '').substring(0, 20)}...</code></td>
                <td>{hb.version || '-'}</td>
                <td>{getStatusBadge(hb.lastSeen)}</td>
                <td>{timeAgo(hb.lastSeen)}</td>
                <td>{hb.ipAddress || '-'}</td>
                <td>{hb.uptime ? `${Math.floor(hb.uptime / 3600)}h` : '-'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}
