import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import api from '../api';

export default function Dashboard() {
  const [stats, setStats] = useState({
    totalClients: 0,
    activeLicenses: 0,
    expiringSoon: 0,
    mrr: 0,
  });
  const [recentAudit, setRecentAudit] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    loadDashboard();
  }, []);

  const loadDashboard = async () => {
    try {
      const [clientsRes, licensesRes, expiringRes] = await Promise.all([
        api.get('/clients'),
        api.get('/licenses'),
        api.get('/audit/expiring', { params: { days: 30 } }),
      ]);

      const clients = clientsRes.data.clients || clientsRes.data || [];
      const licenses = licensesRes.data.licenses || licensesRes.data || [];
      const expiring = expiringRes.data.licenses || expiringRes.data || [];

      const activeLicenses = licenses.filter((l) => l.isActive);

      // Estimate MRR based on tier pricing
      const tierPrices = { Free: 0, Starter: 49, Professional: 199, Enterprise: 499 };
      const mrr = activeLicenses.reduce((sum, l) => sum + (tierPrices[l.tier] || 0), 0);

      setStats({
        totalClients: Array.isArray(clients) ? clients.length : clientsRes.data.total || 0,
        activeLicenses: activeLicenses.length,
        expiringSoon: Array.isArray(expiring) ? expiring.length : expiringRes.data.total || 0,
        mrr,
      });

      // Use compliance or usage endpoint for recent audit activity
      try {
        const usageRes = await api.get('/audit/usage');
        const usageData = usageRes.data.recentActivity || usageRes.data || [];
        setRecentAudit(Array.isArray(usageData) ? usageData.slice(0, 10) : []);
      } catch {
        setRecentAudit([]);
      }
    } catch (err) {
      console.error('Failed to load dashboard:', err);
    } finally {
      setLoading(false);
    }
  };

  if (loading) {
    return <div className="loading">Loading dashboard...</div>;
  }

  return (
    <div>
      <div className="page-header">
        <div>
          <h1>Dashboard</h1>
          <p>Overview of your license server</p>
        </div>
      </div>

      <div className="stats-grid">
        <div className="stat-card teal">
          <span className="stat-label">Total Clients</span>
          <span className="stat-value">{stats.totalClients}</span>
        </div>
        <div className="stat-card blue">
          <span className="stat-label">Active Licenses</span>
          <span className="stat-value">{stats.activeLicenses}</span>
        </div>
        <div className="stat-card orange">
          <span className="stat-label">Expiring (30 days)</span>
          <span className="stat-value">{stats.expiringSoon}</span>
        </div>
        <div className="stat-card green">
          <span className="stat-label">Est. MRR</span>
          <span className="stat-value">${stats.mrr.toLocaleString()}</span>
        </div>
      </div>

      <div className="card">
        <div className="card-header">
          <h3>Recent Activity</h3>
          <Link to="/audit" className="btn btn-sm btn-outline">View All</Link>
        </div>
        {recentAudit.length === 0 ? (
          <div className="empty-state">
            <p>No recent activity to display.</p>
          </div>
        ) : (
          <div className="table-wrapper">
            <table>
              <thead>
                <tr>
                  <th>Event</th>
                  <th>License</th>
                  <th>Client</th>
                  <th>Date</th>
                </tr>
              </thead>
              <tbody>
                {recentAudit.map((entry, i) => (
                  <tr key={entry._id || i}>
                    <td>
                      <span className={`badge badge-${entry.event}`}>
                        {entry.event}
                      </span>
                    </td>
                    <td className="text-mono">{entry.license?.licenseId || entry.licenseId || '-'}</td>
                    <td>{entry.client?.name || entry.clientName || '-'}</td>
                    <td className="text-muted text-sm">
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
