import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { api } from '../lib/api.js';
import { clearToken } from '../lib/auth.js';

// Portal is the front door for RESS's SHARED admin surfaces — the cross-
// product tools every Revexl operator uses (licensing, training,
// marketing, content). The individual product apps (Ancorh, AegisMM,
// Uplift, …) live at their own URLs at customer sites and are not
// managed from here. If a user needs Ancorh they open Ancorh; they do
// not proxy through Portal for it. Keeping product tiles on the
// dashboard just added noise for the actual audience (admins).
const TILE_META = {
    licenses:    { title: 'Licenses',    tag: 'ELS',           blurb: 'License issuance, revenue, fleet health' },
    training:    { title: 'Training',    tag: 'RTP',           blurb: 'Product & compliance training tracks' },
    marketforge: { title: 'MarketForge', tag: 'Marketing',     blurb: 'Grounded content generation + campaigns' },
    docvault:    { title: 'DocVault',    tag: 'Content Suite', blurb: 'Document management + approval workflow' },
    assetforge:  { title: 'AssetForge',  tag: 'Content Suite', blurb: 'Digital asset management + renditions' },
};

// Order matters — this is the tile render order on the dashboard.
const SHARED_SERVICES = ['licenses', 'training', 'marketforge', 'docvault', 'assetforge'];

// Which tiles admins see by default even without an explicit productAccess
// grant — the operator surfaces every Revexl admin uses.
const ADMIN_DEFAULTS = ['licenses', 'training', 'marketforge', 'docvault', 'assetforge'];

export default function Dashboard() {
    const nav = useNavigate();
    const [me, setMe] = useState(null);
    const [products, setProducts] = useState([]);
    const [err, setErr] = useState('');

    useEffect(() => {
        Promise.all([api.me(), api.products()])
            .then(([m, p]) => { setMe(m.user); setProducts(p.products); })
            .catch(e => {
                // 401 means the token in localStorage is stale or expired.
                // api.js already cleared it — bounce to /login so the next
                // render doesn't linger on the empty dashboard.
                if (e.status === 401) { nav('/login', { replace: true }); return; }
                setErr(e.message);
            });
    }, []);

    function logout() {
        clearToken();
        nav('/login', { replace: true });
    }

    function openTile(key) {
        // Full-page navigation so cookies/redirects survive.
        window.location.href = api.ssoUrl(key);
    }

    if (err) return <div className="shell"><div className="alert">{err}</div></div>;
    if (!me) return <div className="shell"><div className="loading">Loading…</div></div>;

    const isAdmin = me.roles.includes('admin');
    const accessible = new Set(products.map(p => p.key));

    // Shared services the user can see = admin's default set (shown to
    // every admin regardless of per-product grants) unioned with anything
    // the productAccess record explicitly grants. Non-admins with no
    // shared-service access see the empty-state note below.
    const sharedTiles = SHARED_SERVICES.filter(k => (isAdmin && ADMIN_DEFAULTS.includes(k)) || accessible.has(k));

    const renderTile = (key) => {
        const meta = TILE_META[key] || { title: key, tag: 'Service', blurb: '' };
        return (
            <button
                key={key}
                className="tile"
                onClick={() => openTile(key)}
                title={`Open ${meta.title}`}
            >
                <div className="tile-tag">{meta.tag}</div>
                <div className="tile-title">{meta.title}</div>
                <div className="tile-blurb">{meta.blurb}</div>
            </button>
        );
    };

    return (
        <div className="shell">
            <header className="topbar">
                <div className="brand">
                    <div className="logo">R</div>
                    <div>
                        <div className="brand-title">Revexl Portal</div>
                        <div className="brand-sub">Enterprise Shared Services</div>
                    </div>
                </div>
                <div className="topbar-right">
                    <span className="user-chip">{me.displayName || me.email}</span>
                    {isAdmin && <Link to="/admin" className="btn-link">Admin</Link>}
                    <button className="btn-link" onClick={logout}>Sign out</button>
                </div>
            </header>

            <main className="dashboard">
                {sharedTiles.length > 0 ? (
                    <>
                        <h2 className="section-title">Shared services</h2>
                        <p className="section-sub">Cross-product admin surfaces — managed once for every Revexl product.</p>
                        <div className="tile-grid">{sharedTiles.map(renderTile)}</div>
                    </>
                ) : (
                    <p className="section-sub">No workspaces are assigned to your account yet.</p>
                )}
            </main>
        </div>
    );
}
