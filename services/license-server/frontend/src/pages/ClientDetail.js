import React, { useState, useEffect } from 'react';
import { useParams, Link } from 'react-router-dom';
import api from '../api';

export default function ClientDetail() {
  const { id } = useParams();
  const [client, setClient] = useState(null);
  const [licenses, setLicenses] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    loadClient();
    // eslint-disable-next-line
  }, [id]);

  const loadClient = async () => {
    try {
      const [clientRes, licensesRes] = await Promise.all([
        api.get(`/clients/${id}`),
        api.get('/licenses', { params: { clientId: id } }),
      ]);
      setClient(clientRes.data);
      setLicenses(licensesRes.data.licenses || licensesRes.data || []);
    } catch (err) {
      setError('Failed to load client details.');
    } finally {
      setLoading(false);
    }
  };

  if (loading) return <div className="loading">Loading client...</div>;
  if (error) return <div className="alert alert-error">{error}</div>;
  if (!client) return <div className="alert alert-error">Client not found.</div>;

  return (
    <div>
      <div className="page-header">
        <div>
          <h1>{client.company}</h1>
          <p>Client ID: {client.clientId}</p>
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          <Link to={`/clients/${id}/edit`} className="btn btn-outline">Edit</Link>
          <Link to={`/licenses/new?clientId=${id}`} className="btn btn-primary">+ New License</Link>
        </div>
      </div>

      <div className="card">
        <div className="card-header">
          <h3>Client Information</h3>
          <span className={`badge badge-${client.paymentStatus}`}>{client.paymentStatus}</span>
        </div>
        <div className="detail-grid">
          <div>
            <div className="detail-field">
              <span className="detail-label">Contact Name</span>
              <span className="detail-value">{client.name}</span>
            </div>
            <div className="detail-field">
              <span className="detail-label">Email</span>
              <span className="detail-value">{client.contactEmail}</span>
            </div>
            <div className="detail-field">
              <span className="detail-label">Phone</span>
              <span className="detail-value">{client.contactPhone || '-'}</span>
            </div>
            <div className="detail-field">
              <span className="detail-label">Sales Rep</span>
              <span className="detail-value">{client.salesRep || '-'}</span>
            </div>
          </div>
          <div>
            <div className="detail-field">
              <span className="detail-label">Deployment Type</span>
              <span className="detail-value">{client.deploymentType}</span>
            </div>
            <div className="detail-field">
              <span className="detail-label">Region</span>
              <span className="detail-value">{client.region || '-'}</span>
            </div>
            <div className="detail-field">
              <span className="detail-label">Created</span>
              <span className="detail-value">
                {client.createdAt ? new Date(client.createdAt).toLocaleDateString() : '-'}
              </span>
            </div>
            <div className="detail-field">
              <span className="detail-label">Stripe Customer</span>
              <span className="detail-value text-mono">{client.stripeCustomerId || '-'}</span>
            </div>
          </div>
        </div>
        {client.notes && (
          <div className="detail-field mt-16">
            <span className="detail-label">Notes</span>
            <span className="detail-value">{client.notes}</span>
          </div>
        )}
      </div>

      <div className="card">
        <div className="card-header">
          <h3>Licenses ({licenses.length})</h3>
          <Link to={`/licenses/new?clientId=${id}`} className="btn btn-sm btn-primary">
            + Generate License
          </Link>
        </div>
        {licenses.length === 0 ? (
          <div className="empty-state">
            <p>No licenses for this client yet.</p>
          </div>
        ) : (
          <div className="table-wrapper">
            <table>
              <thead>
                <tr>
                  <th>License ID</th>
                  <th>Tier</th>
                  <th>Status</th>
                  <th>Modules</th>
                  <th>User Limit</th>
                  <th>Expires</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {licenses.map((lic) => (
                  <tr key={lic._id}>
                    <td className="text-mono">{lic.licenseId}</td>
                    <td>
                      <span className={`badge badge-${lic.tier?.toLowerCase()}`}>{lic.tier}</span>
                    </td>
                    <td>
                      <span className={`badge badge-${lic.isActive ? 'active' : 'revoked'}`}>
                        {lic.isActive ? (lic.expiresAt && new Date(lic.expiresAt) < new Date() ? 'Expired' : 'Active') : 'Revoked'}
                      </span>
                    </td>
                    <td>{lic.modules?.filter((m) => m.enabled).length || 0}</td>
                    <td>{lic.userLimit}</td>
                    <td className="text-sm">
                      {lic.perpetual ? 'Perpetual' : lic.expiresAt ? new Date(lic.expiresAt).toLocaleDateString() : '-'}
                    </td>
                    <td>
                      <Link to={`/licenses/${lic._id}`} className="btn btn-sm btn-outline">View</Link>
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
