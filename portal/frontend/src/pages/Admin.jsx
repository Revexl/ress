import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { api } from '../lib/api.js';
import { clearToken } from '../lib/auth.js';

export default function Admin() {
    const nav = useNavigate();
    const [events, setEvents] = useState(null);
    const [counts, setCounts] = useState([]);
    const [err, setErr] = useState('');
    const [service, setService] = useState('');
    const [action,  setAction ] = useState('');

    async function load() {
        try {
            const q = new URLSearchParams();
            if (service) q.set('service', service);
            if (action)  q.set('action',  action);
            q.set('limit', 100);
            const r = await api.request(`/admin/audit-events?${q.toString()}`);
            setEvents(r.events);
            setCounts(r.serviceCounts);
        } catch (e) {
            if (e.status === 401) { nav('/login', { replace: true }); return; }
            if (e.status === 403) { setErr('Admin access required.'); return; }
            setErr(e.message);
        }
    }

    useEffect(() => { load(); }, [service, action]);

    function logout() { clearToken(); nav('/login', { replace: true }); }

    if (err) return <div className="shell"><div className="alert">{err}</div></div>;
    if (!events) return <div className="shell"><div className="loading">Loading…</div></div>;

    return (
        <div className="shell">
            <header className="topbar">
                <div className="brand">
                    <div className="logo">R</div>
                    <div>
                        <div className="brand-title">Revexl Portal — Admin</div>
                        <div className="brand-sub">Audit log across every service</div>
                    </div>
                </div>
                <div className="topbar-right">
                    <Link to="/" className="btn-link">← Dashboard</Link>
                    <button className="btn-link" onClick={logout}>Sign out</button>
                </div>
            </header>

            <main className="dashboard">
                <h2 className="section-title">Audit events</h2>
                <p className="section-sub">
                    Every service (Portal, RTP, ELS via winston) writes through <code>@ress/audit</code>.
                    Postgres sink lands rows here. Cross-service provenance ("this user got enrolled because License X was issued") is visible in the <code>changes</code> column.
                </p>

                <div className="admin-filters">
                    <label>
                        Service:
                        <select value={service} onChange={e => setService(e.target.value)}>
                            <option value="">All ({counts.reduce((n, c) => n + c.n, 0)})</option>
                            {counts.map(c => (
                                <option key={c.service} value={c.service}>{c.service} ({c.n})</option>
                            ))}
                        </select>
                    </label>
                    <label>
                        Action contains:
                        <input
                            type="text"
                            value={action}
                            onChange={e => setAction(e.target.value)}
                            placeholder="e.g. auth.login"
                        />
                    </label>
                    <button className="btn-link" onClick={() => { setService(''); setAction(''); }}>Clear</button>
                </div>

                <div className="audit-table">
                    <div className="audit-row audit-head">
                        <span>When</span>
                        <span>Service</span>
                        <span>Action</span>
                        <span>Actor</span>
                        <span>Target</span>
                        <span>Changes</span>
                    </div>
                    {events.length === 0 && (
                        <div className="audit-row audit-empty">No events match the current filter.</div>
                    )}
                    {events.map(e => (
                        <div key={e.id} className="audit-row">
                            <span title={e.createdAt}>{new Date(e.createdAt).toLocaleString()}</span>
                            <span className={`chip chip-svc-${e.service}`}>{e.service}</span>
                            <span className="mono">{e.action}</span>
                            <span>{e.actorEmail || <em className="muted">system</em>}</span>
                            <span className="mono muted">{e.targetType ? `${e.targetType}:${e.targetId}` : '—'}</span>
                            <span className="mono changes-cell">{JSON.stringify(e.changes)}</span>
                        </div>
                    ))}
                </div>
            </main>
        </div>
    );
}
