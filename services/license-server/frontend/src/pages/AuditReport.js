import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import api from '../api';

function getClientStatus(client, licenses) {
  const clientLicenses = licenses.filter(
    (l) => (l.client?._id || l.client) === client._id
  );

  if (clientLicenses.length === 0) return 'inactive';

  const hasRevoked = clientLicenses.some((l) => !l.isActive || l.revokedAt);
  const hasExpired = clientLicenses.some(
    (l) => !l.perpetual && l.expiresAt && new Date(l.expiresAt) < new Date() && l.isActive
  );
  const hasExpiring = clientLicenses.some((l) => {
    if (l.perpetual || !l.expiresAt || !l.isActive) return false;
    const days = Math.ceil((new Date(l.expiresAt) - new Date()) / (1000 * 60 * 60 * 24));
    return days > 0 && days <= 30;
  });
  const hasActive = clientLicenses.some(
    (l) => l.isActive && (l.perpetual || !l.expiresAt || new Date(l.expiresAt) > new Date())
  );

  if (hasRevoked && !hasActive) return 'revoked';
  if (hasExpired && !hasActive) return 'expired';
  if (hasExpiring) return 'expiring';
  if (hasActive) return 'ok';
  return 'inactive';
}

export default function AuditReport() {
  const [clients, setClients] = useState([]);
  const [licenses, setLicenses] = useState([]);
  const [expiring, setExpiring] = useState([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState('');
  const [deploymentFilter, setDeploymentFilter] = useState('');

  useEffect(() => {
    loadData();
  }, []);

  const loadData = async () => {
    try {
      const [clientsRes, licensesRes, expiringRes] = await Promise.all([
        api.get('/clients'),
        api.get('/licenses', { params: { limit: 500 } }),
        api.get('/audit/expiring', { params: { days: 90 } }),
      ]);

      setClients(clientsRes.data.clients || clientsRes.data || []);
      setLicenses(licensesRes.data.licenses || licensesRes.data || []);
      setExpiring(expiringRes.data.licenses || expiringRes.data || []);
    } catch (err) {
      console.error('Failed to load audit data:', err);
    } finally {
      setLoading(false);
    }
  };

  const clientsWithStatus = clients.map((c) => ({
    ...c,
    complianceStatus: getClientStatus(c, licenses),
  }));

  const filtered = clientsWithStatus.filter((c) => {
    const matchStatus = !statusFilter || c.complianceStatus === statusFilter;
    const matchDeploy = !deploymentFilter || c.deploymentType === deploymentFilter;
    return matchStatus && matchDeploy;
  });

  const statusCounts = clientsWithStatus.reduce((acc, c) => {
    acc[c.complianceStatus] = (acc[c.complianceStatus] || 0) + 1;
    return acc;
  }, {});

  if (loading) return <div className="loading">Loading audit report...</div>;

  return (
    <div>
      <div className="page-header">
        <div>
          <h1>Audit & Compliance</h1>
          <p>License compliance overview across all clients</p>
        </div>
      </div>

      {/* Summary Stats */}
      <div className="stats-grid">
        <div className="stat-card green">
          <span className="stat-label">OK</span>
          <span className="stat-value">{statusCounts.ok || 0}</span>
        </div>
        <div className="stat-card orange">
          <span className="stat-label">Expiring Soon</span>
          <span className="stat-value">{statusCounts.expiring || 0}</span>
        </div>
        <div className="stat-card" style={{ borderLeft: '4px solid var(--red)' }}>
          <span className="stat-label">Expired</span>
          <span className="stat-value">{statusCounts.expired || 0}</span>
        </div>
        <div className="stat-card" style={{ borderLeft: '4px solid var(--gray)' }}>
          <span className="stat-label">Revoked / Inactive</span>
          <span className="stat-value">{(statusCounts.revoked || 0) + (statusCounts.inactive || 0)}</span>
        </div>
      </div>

      {/* Filters */}
      <div className="toolbar">
        <select
          className="filter-select"
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
        >
          <option value="">All Statuses</option>
          <option value="ok">OK</option>
          <option value="expiring">Expiring</option>
          <option value="expired">Expired</option>
          <option value="revoked">Revoked</option>
          <option value="inactive">Inactive</option>
        </select>
        <select
          className="filter-select"
          value={deploymentFilter}
          onChange={(e) => setDeploymentFilter(e.target.value)}
        >
          <option value="">All Deployments</option>
          <option value="saas">SaaS</option>
          <option value="dedicated">Dedicated</option>
          <option value="on-premise">On-Premise</option>
        </select>
      </div>

      {/* Compliance Table */}
      <div className="card">
        <div className="card-header">
          <h3>Client Compliance ({filtered.length})</h3>
        </div>
        {filtered.length === 0 ? (
          <div className="empty-state">
            <p>No clients match the selected filters.</p>
          </div>
        ) : (
          <div className="table-wrapper">
            <table>
              <thead>
                <tr>
                  <th>Client ID</th>
                  <th>Company</th>
                  <th>Contact</th>
                  <th>Deployment</th>
                  <th>Payment</th>
                  <th>Compliance</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((client) => (
                  <tr key={client._id}>
                    <td className="text-mono">{client.clientId}</td>
                    <td>{client.company}</td>
                    <td className="text-sm">{client.name}</td>
                    <td className="text-sm">{client.deploymentType}</td>
                    <td>
                      <span className={`badge badge-${client.paymentStatus}`}>
                        {client.paymentStatus}
                      </span>
                    </td>
                    <td>
                      <span className={`badge badge-${client.complianceStatus}`}>
                        {client.complianceStatus}
                      </span>
                    </td>
                    <td>
                      <Link to={`/clients/${client._id}`} className="btn btn-sm btn-outline">
                        View
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Upcoming Expirations */}
      <div className="card">
        <div className="card-header">
          <h3>Upcoming Expirations (90 days)</h3>
        </div>
        {expiring.length === 0 ? (
          <div className="empty-state">
            <p>No licenses expiring in the next 90 days.</p>
          </div>
        ) : (
          <div className="table-wrapper">
            <table>
              <thead>
                <tr>
                  <th>License ID</th>
                  <th>Client</th>
                  <th>Tier</th>
                  <th>Expires</th>
                  <th>Days Left</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {expiring.map((lic) => {
                  const daysLeft = lic.expiresAt
                    ? Math.ceil((new Date(lic.expiresAt) - new Date()) / (1000 * 60 * 60 * 24))
                    : null;
                  return (
                    <tr key={lic._id}>
                      <td className="text-mono">{lic.licenseId}</td>
                      <td>{lic.client?.company || lic.client?.name || '-'}</td>
                      <td>
                        <span className={`badge badge-${lic.tier?.toLowerCase()}`}>{lic.tier}</span>
                      </td>
                      <td className="text-sm">
                        {lic.expiresAt ? new Date(lic.expiresAt).toLocaleDateString() : '-'}
                      </td>
                      <td>
                        <span
                          className={`badge ${daysLeft !== null && daysLeft <= 7 ? 'badge-expired' : daysLeft !== null && daysLeft <= 30 ? 'badge-expiring' : 'badge-active'}`}
                        >
                          {daysLeft !== null ? `${daysLeft} days` : '-'}
                        </span>
                      </td>
                      <td>
                        <Link to={`/licenses/${lic._id}`} className="btn btn-sm btn-outline">
                          View
                        </Link>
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
