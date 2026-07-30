import React, { useState, useEffect } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import api from '../api';

const EMPTY_FORM = {
  name: '',
  company: '',
  contactEmail: '',
  contactPhone: '',
  deploymentType: 'saas',
  region: '',
  salesRep: '',
  notes: '',
};

export default function ClientForm() {
  const navigate = useNavigate();
  const { id } = useParams();
  const isEdit = Boolean(id);

  const [form, setForm] = useState(EMPTY_FORM);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (isEdit) {
      loadClient();
    }
    // eslint-disable-next-line
  }, [id]);

  const loadClient = async () => {
    setLoading(true);
    try {
      const res = await api.get(`/clients/${id}`);
      const client = res.data;
      setForm({
        name: client.name || '',
        company: client.company || '',
        contactEmail: client.contactEmail || '',
        contactPhone: client.contactPhone || '',
        deploymentType: client.deploymentType || 'saas',
        region: client.region || '',
        salesRep: client.salesRep || '',
        notes: client.notes || '',
      });
    } catch (err) {
      setError('Failed to load client.');
    } finally {
      setLoading(false);
    }
  };

  const handleChange = (e) => {
    setForm({ ...form, [e.target.name]: e.target.value });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSaving(true);

    try {
      if (isEdit) {
        await api.put(`/clients/${id}`, form);
        navigate(`/clients/${id}`);
      } else {
        const res = await api.post('/clients', form);
        const newClient = res.data;
        navigate(`/clients/${newClient._id}`);
      }
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to save client.');
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <div className="loading">Loading client...</div>;

  return (
    <div>
      <div className="page-header">
        <div>
          <h1>{isEdit ? 'Edit Client' : 'New Client'}</h1>
          <p>{isEdit ? 'Update client information' : 'Register a new client'}</p>
        </div>
      </div>

      {error && <div className="alert alert-error">{error}</div>}

      <div className="card">
        <form onSubmit={handleSubmit}>
          <div className="form-row">
            <div className="form-group">
              <label>Contact Name *</label>
              <input
                type="text"
                name="name"
                value={form.name}
                onChange={handleChange}
                required
                placeholder="John Doe"
              />
            </div>
            <div className="form-group">
              <label>Company *</label>
              <input
                type="text"
                name="company"
                value={form.company}
                onChange={handleChange}
                required
                placeholder="Acme Corp"
              />
            </div>
          </div>

          <div className="form-row">
            <div className="form-group">
              <label>Email *</label>
              <input
                type="email"
                name="contactEmail"
                value={form.contactEmail}
                onChange={handleChange}
                required
                placeholder="john@acme.com"
              />
            </div>
            <div className="form-group">
              <label>Phone</label>
              <input
                type="tel"
                name="contactPhone"
                value={form.contactPhone}
                onChange={handleChange}
                placeholder="+1 (555) 000-0000"
              />
            </div>
          </div>

          <div className="form-row">
            <div className="form-group">
              <label>Deployment Type</label>
              <select name="deploymentType" value={form.deploymentType} onChange={handleChange}>
                <option value="saas">SaaS</option>
                <option value="dedicated">Dedicated</option>
                <option value="on-premise">On-Premise</option>
              </select>
            </div>
            <div className="form-group">
              <label>Region</label>
              <select name="region" value={form.region} onChange={handleChange}>
                <option value="">Select Region...</option>
                <optgroup label="Middle East">
                  <option value="UAE">UAE</option>
                  <option value="Saudi Arabia">Saudi Arabia</option>
                  <option value="Oman">Oman</option>
                  <option value="Qatar">Qatar</option>
                  <option value="Bahrain">Bahrain</option>
                  <option value="Kuwait">Kuwait</option>
                </optgroup>
                <optgroup label="Africa">
                  <option value="Sudan">Sudan</option>
                  <option value="Mauritania">Mauritania</option>
                  <option value="Senegal">Senegal</option>
                  <option value="Nigeria">Nigeria</option>
                  <option value="Kenya">Kenya</option>
                  <option value="South Africa">South Africa</option>
                  <option value="Egypt">Egypt</option>
                </optgroup>
                <optgroup label="South Asia">
                  <option value="India">India</option>
                  <option value="Pakistan">Pakistan</option>
                  <option value="Bangladesh">Bangladesh</option>
                  <option value="Sri Lanka">Sri Lanka</option>
                </optgroup>
                <optgroup label="Southeast Asia">
                  <option value="Malaysia">Malaysia</option>
                  <option value="Singapore">Singapore</option>
                  <option value="Indonesia">Indonesia</option>
                  <option value="Philippines">Philippines</option>
                </optgroup>
                <optgroup label="Europe">
                  <option value="United Kingdom">United Kingdom</option>
                  <option value="Germany">Germany</option>
                  <option value="France">France</option>
                  <option value="Netherlands">Netherlands</option>
                </optgroup>
                <optgroup label="Americas">
                  <option value="United States">United States</option>
                  <option value="Canada">Canada</option>
                  <option value="Brazil">Brazil</option>
                  <option value="Mexico">Mexico</option>
                </optgroup>
                <optgroup label="Asia Pacific">
                  <option value="Australia">Australia</option>
                  <option value="Japan">Japan</option>
                  <option value="South Korea">South Korea</option>
                </optgroup>
              </select>
            </div>
          </div>

          <div className="form-group">
            <label>Sales Representative</label>
            <input
              type="text"
              name="salesRep"
              value={form.salesRep}
              onChange={handleChange}
              placeholder="Sales rep name"
            />
          </div>

          <div className="form-group">
            <label>Notes</label>
            <textarea
              name="notes"
              value={form.notes}
              onChange={handleChange}
              placeholder="Additional notes about this client..."
            />
          </div>

          <div className="form-actions">
            <button type="submit" className="btn btn-primary" disabled={saving}>
              {saving ? 'Saving...' : isEdit ? 'Update Client' : 'Create Client'}
            </button>
            <button type="button" className="btn btn-outline" onClick={() => navigate(-1)}>
              Cancel
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
