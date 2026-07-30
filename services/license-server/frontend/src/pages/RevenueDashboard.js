import React, { useState, useEffect, useCallback } from 'react';
import { LineChart, Line, PieChart, Pie, Cell, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer } from 'recharts';
import api from '../api';

const COLORS = ['#0d9488', '#3b82f6', '#f59e0b', '#8b5cf6'];
const TIER_COLORS = { free: '#94a3b8', starter: '#3b82f6', professional: '#f59e0b', enterprise: '#8b5cf6' };

function fmt(val) {
  if (val >= 1000000) return `$${(val / 1000000).toFixed(1)}M`;
  if (val >= 1000) return `$${(val / 1000).toFixed(1)}K`;
  return `$${val}`;
}

export default function RevenueDashboard() {
  const [summary, setSummary] = useState(null);
  const [trend, setTrend] = useState([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    try {
      const [sumRes, trendRes] = await Promise.all([
        api.get('/revenue/summary'),
        api.get('/revenue/trend?months=12'),
      ]);
      setSummary(sumRes.data);
      setTrend(trendRes.data || []);
    } catch {
      setSummary(null);
      setTrend([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  if (loading) return <div className="loading">Loading revenue data...</div>;

  const pieData = summary?.revenueByTier
    ? Object.entries(summary.revenueByTier).map(([tier, value]) => ({ name: tier.charAt(0).toUpperCase() + tier.slice(1), value }))
    : [];

  const tierCountData = summary?.licensesByTier
    ? Object.entries(summary.licensesByTier).map(([tier, count]) => ({ tier: tier.charAt(0).toUpperCase() + tier.slice(1), count }))
    : [];

  return (
    <div>
      <div className="page-header">
        <div>
          <h1>Revenue Dashboard</h1>
          <p className="page-subtitle">Financial metrics and billing analytics</p>
        </div>
        <button className="btn btn-primary" onClick={load}>Refresh</button>
      </div>

      {/* KPI Cards */}
      <div className="stats-row" style={{ marginBottom: 24 }}>
        <div className="stat-card stat-card-teal">
          <div className="stat-label">MRR</div>
          <div className="stat-value">{fmt(summary?.mrr || 0)}</div>
        </div>
        <div className="stat-card stat-card-blue">
          <div className="stat-label">ARR</div>
          <div className="stat-value">{fmt(summary?.arr || 0)}</div>
        </div>
        <div className="stat-card stat-card-orange">
          <div className="stat-label">Churn Rate</div>
          <div className="stat-value">{summary?.churnRate || 0}%</div>
        </div>
        <div className="stat-card stat-card-green">
          <div className="stat-label">ARPU</div>
          <div className="stat-value">{fmt(summary?.arpu || 0)}</div>
        </div>
      </div>

      <div className="stats-row" style={{ marginBottom: 24 }}>
        <div className="stat-card" style={{ borderLeft: '4px solid #8b5cf6' }}>
          <div className="stat-label">LTV</div>
          <div className="stat-value">{fmt(summary?.ltv || 0)}</div>
        </div>
        <div className="stat-card" style={{ borderLeft: '4px solid #10b981' }}>
          <div className="stat-label">Expansion Revenue</div>
          <div className="stat-value">{fmt(summary?.expansionRevenue || 0)}</div>
        </div>
        <div className="stat-card" style={{ borderLeft: '4px solid #3b82f6' }}>
          <div className="stat-label">Active Clients</div>
          <div className="stat-value">{summary?.activeClients || 0}</div>
        </div>
        <div className="stat-card" style={{ borderLeft: '4px solid #64748b' }}>
          <div className="stat-label">Active Licenses</div>
          <div className="stat-value">{summary?.activeLicenses || 0}</div>
        </div>
      </div>

      {/* Charts Row */}
      <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr', gap: 20, marginBottom: 24 }}>
        {/* MRR Trend */}
        <div className="card" style={{ padding: 20 }}>
          <h3 style={{ marginTop: 0, marginBottom: 16, fontSize: 16, fontWeight: 600 }}>MRR Trend (12 Months)</h3>
          <ResponsiveContainer width="100%" height={280}>
            <LineChart data={trend}>
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
              <XAxis dataKey="month" tick={{ fontSize: 12 }} />
              <YAxis tick={{ fontSize: 12 }} tickFormatter={v => `$${v}`} />
              <Tooltip formatter={(v) => [`$${v}`, 'MRR']} />
              <Line type="monotone" dataKey="mrr" stroke="#0d9488" strokeWidth={2} dot={{ r: 4 }} />
            </LineChart>
          </ResponsiveContainer>
        </div>

        {/* Revenue by Tier Pie */}
        <div className="card" style={{ padding: 20 }}>
          <h3 style={{ marginTop: 0, marginBottom: 16, fontSize: 16, fontWeight: 600 }}>Revenue by Tier</h3>
          {pieData.length > 0 ? (
            <ResponsiveContainer width="100%" height={280}>
              <PieChart>
                <Pie data={pieData} cx="50%" cy="50%" innerRadius={50} outerRadius={90} dataKey="value" label={({ name, value }) => `${name}: ${fmt(value)}`}>
                  {pieData.map((entry, i) => (
                    <Cell key={i} fill={TIER_COLORS[entry.name.toLowerCase()] || COLORS[i % COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip formatter={(v) => fmt(v)} />
              </PieChart>
            </ResponsiveContainer>
          ) : (
            <p style={{ color: '#94a3b8', textAlign: 'center', marginTop: 60 }}>No revenue data yet</p>
          )}
        </div>
      </div>

      {/* Bottom Charts Row */}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 20 }}>
        {/* New Clients vs Churned */}
        <div className="card" style={{ padding: 20 }}>
          <h3 style={{ marginTop: 0, marginBottom: 16, fontSize: 16, fontWeight: 600 }}>New vs Churned (Monthly)</h3>
          <ResponsiveContainer width="100%" height={250}>
            <BarChart data={trend}>
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
              <XAxis dataKey="month" tick={{ fontSize: 12 }} />
              <YAxis tick={{ fontSize: 12 }} />
              <Tooltip />
              <Legend />
              <Bar dataKey="newClients" name="New Clients" fill="#10b981" />
              <Bar dataKey="churned" name="Churned" fill="#ef4444" />
            </BarChart>
          </ResponsiveContainer>
        </div>

        {/* Licenses by Tier */}
        <div className="card" style={{ padding: 20 }}>
          <h3 style={{ marginTop: 0, marginBottom: 16, fontSize: 16, fontWeight: 600 }}>Licenses by Tier</h3>
          <ResponsiveContainer width="100%" height={250}>
            <BarChart data={tierCountData} layout="vertical">
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
              <XAxis type="number" tick={{ fontSize: 12 }} />
              <YAxis type="category" dataKey="tier" tick={{ fontSize: 12 }} width={100} />
              <Tooltip />
              <Bar dataKey="count" name="Licenses">
                {tierCountData.map((entry, i) => (
                  <Cell key={i} fill={TIER_COLORS[entry.tier.toLowerCase()] || COLORS[i]} />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>
    </div>
  );
}
