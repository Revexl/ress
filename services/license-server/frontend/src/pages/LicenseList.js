import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import api from '../api';

function getStatus(license) {
  if (!license.isActive) return 'revoked';
  if (license.revokedAt) return 'revoked';
  if (!license.perpetual && license.expiresAt && new Date(license.expiresAt) < new Date()) return 'expired';
  if (!license.perpetual && license.expiresAt) {
    const days = Math.ceil((new Date(license.expiresAt) - new Date()) / (1000 * 60 * 60 * 24));
    if (days <= 30) return 'expiring';
  }
  return 'active';
}

export default function LicenseList() {
  const [licenses, setLicenses] = useState([]);
  const [loading, setLoading] = useState(true);
  const [tierFilter, setTierFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');

  useEffect(() => {
    loadLicenses();
  }, []);

  const loadLicenses = async () => {
    try {
      const res = await api.get('/licenses', { params: { limit: 200 } });
      setLicenses(res.data.licenses || res.data || []);
    } catch (err) {
      console.error('Failed to load licenses:', err);
    } finally {
      setLoading(false);
    }
  };

  const filtered = licenses.filter((l) => {
    const status = getStatus(l);
    const matchTier = !tierFilter || l.tier === tierFilter;
    const matchStatus = !statusFilter || status === statusFilter;
    return matchTier && matchStatus;
  });

  if (loading) return <div className="loading">Loading licenses...</div>;

  return (
    <div>
      <div className="page-header">
        <div>
          <h1>Licenses</h1>
          <p>{licenses.length} total licenses</p>
        </div>
        <Link to="/licenses/new" className="btn btn-primary">+ Generate License</Link>
      </div>

      <div className="toolbar">
        <select
          className="filter-select"
          value={tierFilter}
          onChange={(e) => setTierFilter(e.target.value)}
        >
          <option value="">All Tiers</option>
          <option value="Free">Free</option>
          <option value="Starter">Starter</option>
          <option value="Professional">Professional</option>
          <option value="Enterprise">Enterprise</option>
        </select>
        <select
          className="filter-select"
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
        >
          <option value="">All Statuses</option>
          <option value="active">Active</option>
          <option value="expiring">Expiring Soon</option>
          <option value="expired">Expired</option>
          <option value="revoked">Revoked</option>
        </select>
      </div>

      <div className="card">
        {filtered.length === 0 ? (
          <div className="empty-state">
            <h3>No licenses found</h3>
            <p>Try adjusting your filters.</p>
          </div>
        ) : (
          <div className="table-wrapper">
            <table>
              <thead>
                <tr>
                  <th>License ID</th>
                  <th>Client</th>
                  <th>Tier</th>
                  <th>Type</th>
                  <th>Status</th>
                  <th>Modules</th>
                  <th>Users</th>
                  <th>Regions</th>
                  <th>Expires</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((lic) => {
                  const status = getStatus(lic);
                  return (
                    <tr key={lic._id}>
                      <td className="text-mono">{lic.licenseId}</td>
                      <td>{lic.client?.company || lic.client?.name || '-'}</td>
                      <td>
                        <span className={`badge badge-${lic.tier?.toLowerCase()}`}>{lic.tier}</span>
                      </td>
                      <td>
                        {lic.whiteLabel?.enabled ? (
                          <span style={{ display: 'inline-flex', flexDirection: 'column', gap: 2 }}>
                            <span style={{ padding: '2px 8px', borderRadius: 4, fontSize: 10, fontWeight: 600, background: '#ede9fe', color: '#6d28d9' }}>White-Label</span>
                            {lic.whiteLabel.brandName && <span style={{ fontSize: 10, color: '#6d28d9' }}>{lic.whiteLabel.brandName}</span>}
                          </span>
                        ) : (
                          <span style={{ fontSize: 11, color: '#94a3b8' }}>Standard</span>
                        )}
                      </td>
                      <td>
                        <span className={`badge badge-${status}`}>{status}</span>
                      </td>
                      <td>{lic.modules?.filter((m) => m.enabled).length || 0}</td>
                      <td>{lic.userLimit}</td>
                      <td className="text-sm">
                        {lic.allowedRegions?.length > 0 ? (
                          <span style={{ fontSize: 11, color: '#0d9488' }}>{lic.allowedRegions.join(', ')}</span>
                        ) : (
                          <span style={{ fontSize: 11, color: '#94a3b8' }}>All</span>
                        )}
                      </td>
                      <td className="text-sm">
                        {lic.perpetual ? 'Perpetual' : lic.expiresAt ? new Date(lic.expiresAt).toLocaleDateString() : '-'}
                      </td>
                      <td>
                        <Link to={`/licenses/${lic._id}`} className="btn btn-sm btn-outline">View</Link>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
