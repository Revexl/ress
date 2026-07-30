import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import api from '../api';

export default function ClientList() {
  const [clients, setClients] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');

  useEffect(() => {
    loadClients();
  }, []);

  const loadClients = async () => {
    try {
      const res = await api.get('/clients');
      setClients(res.data.clients || res.data || []);
    } catch (err) {
      console.error('Failed to load clients:', err);
    } finally {
      setLoading(false);
    }
  };

  const filtered = clients.filter((c) => {
    const matchSearch =
      !search ||
      c.name?.toLowerCase().includes(search.toLowerCase()) ||
      c.company?.toLowerCase().includes(search.toLowerCase()) ||
      c.clientId?.toLowerCase().includes(search.toLowerCase());

    const matchStatus = !statusFilter || c.paymentStatus === statusFilter;

    return matchSearch && matchStatus;
  });

  if (loading) return <div className="loading">Loading clients...</div>;

  return (
    <div>
      <div className="page-header">
        <div>
          <h1>Clients</h1>
          <p>{clients.length} total clients</p>
        </div>
        <Link to="/clients/new" className="btn btn-primary">+ New Client</Link>
      </div>

      <div className="toolbar">
        <input
          type="text"
          className="search-input"
          placeholder="Search by name, company, or ID..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        <select
          className="filter-select"
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
        >
          <option value="">All Statuses</option>
          <option value="active">Active</option>
          <option value="trial">Trial</option>
          <option value="overdue">Overdue</option>
          <option value="suspended">Suspended</option>
          <option value="cancelled">Cancelled</option>
        </select>
      </div>

      <div className="card">
        {filtered.length === 0 ? (
          <div className="empty-state">
            <h3>No clients found</h3>
            <p>Try adjusting your search or filters.</p>
          </div>
        ) : (
          <div className="table-wrapper">
            <table>
              <thead>
                <tr>
                  <th>Client ID</th>
                  <th>Name</th>
                  <th>Company</th>
                  <th>Deployment</th>
                  <th>Payment Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((client) => (
                  <tr key={client._id}>
                    <td className="text-mono">{client.clientId}</td>
                    <td>{client.name}</td>
                    <td>{client.company}</td>
                    <td className="text-sm">{client.deploymentType}</td>
                    <td>
                      <span className={`badge badge-${client.paymentStatus}`}>
                        {client.paymentStatus}
                      </span>
                    </td>
                    <td>
                      <Link to={`/clients/${client._id}`} className="btn btn-sm btn-outline">
                        View
                      </Link>{' '}
                      <Link to={`/clients/${client._id}/edit`} className="btn btn-sm btn-outline">
                        Edit
                      </Link>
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
