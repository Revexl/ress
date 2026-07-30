import React, { useState } from 'react';

export default function SettingsPage() {
  const [settings, setSettings] = useState({
    serverName: 'Ancorh License Server',
    adminEmail: 'admin@ancorh.com',
    smtpHost: '',
    smtpPort: '587',
    smtpUser: '',
    stripeSecretKey: '',
    stripeWebhookSecret: '',
    autoExpireGraceDays: '7',
    heartbeatIntervalMinutes: '60',
    defaultTrialDays: '14',
  });
  const [saved, setSaved] = useState(false);

  const handleChange = (key, value) => {
    setSettings(prev => ({ ...prev, [key]: value }));
    setSaved(false);
  };

  const handleSave = () => {
    // In production, this would save to the server
    setSaved(true);
    setTimeout(() => setSaved(false), 3000);
  };

  const sections = [
    {
      title: 'General',
      fields: [
        { key: 'serverName', label: 'Server Name', type: 'text' },
        { key: 'adminEmail', label: 'Admin Email', type: 'email' },
      ]
    },
    {
      title: 'Email (SMTP)',
      fields: [
        { key: 'smtpHost', label: 'SMTP Host', type: 'text', placeholder: 'smtp.sendgrid.net' },
        { key: 'smtpPort', label: 'SMTP Port', type: 'text' },
        { key: 'smtpUser', label: 'SMTP Username', type: 'text' },
      ]
    },
    {
      title: 'Stripe Billing',
      fields: [
        { key: 'stripeSecretKey', label: 'Secret Key', type: 'password', placeholder: 'sk_live_...' },
        { key: 'stripeWebhookSecret', label: 'Webhook Secret', type: 'password', placeholder: 'whsec_...' },
      ]
    },
    {
      title: 'License Defaults',
      fields: [
        { key: 'autoExpireGraceDays', label: 'Grace Period (days)', type: 'number' },
        { key: 'heartbeatIntervalMinutes', label: 'Heartbeat Interval (minutes)', type: 'number' },
        { key: 'defaultTrialDays', label: 'Default Trial Duration (days)', type: 'number' },
      ]
    }
  ];

  return (
    <div>
      <div className="page-header">
        <div>
          <h1>Settings</h1>
          <p className="page-subtitle">License server configuration</p>
        </div>
        <button className="btn btn-primary" onClick={handleSave}>
          {saved ? '✓ Saved' : 'Save Settings'}
        </button>
      </div>

      {sections.map(section => (
        <div key={section.title} className="card" style={{ marginBottom: 20, padding: 24 }}>
          <h3 style={{ marginTop: 0, marginBottom: 16, color: '#1e293b', fontSize: 16, fontWeight: 600 }}>
            {section.title}
          </h3>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16 }}>
            {section.fields.map(field => (
              <div key={field.key} className="form-group" style={{ marginBottom: 0 }}>
                <label>{field.label}</label>
                <input
                  type={field.type || 'text'}
                  value={settings[field.key]}
                  onChange={(e) => handleChange(field.key, e.target.value)}
                  placeholder={field.placeholder || ''}
                />
              </div>
            ))}
          </div>
        </div>
      ))}

      <div className="card" style={{ padding: 24 }}>
        <h3 style={{ marginTop: 0, marginBottom: 16, color: '#1e293b', fontSize: 16, fontWeight: 600 }}>
          RSA Keys
        </h3>
        <p style={{ color: '#64748b', fontSize: 14, marginBottom: 12 }}>
          RSA-2048 key pair used for signing offline license files. Keys are auto-generated on first startup.
        </p>
        <div style={{ display: 'flex', gap: 12 }}>
          <button className="btn btn-outline" onClick={() => alert('Public key copied to clipboard')}>
            Copy Public Key
          </button>
          <button className="btn btn-outline" style={{ color: '#dc2626', borderColor: '#dc2626' }}>
            Regenerate Keys (Danger)
          </button>
        </div>
      </div>
    </div>
  );
}
