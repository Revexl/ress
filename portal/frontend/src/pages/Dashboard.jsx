import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { api } from '../lib/api.js';
import { clearToken } from '../lib/auth.js';

// Which tile links to which handoff target. Real products (ancorh,
// aegismm, marketforge, docvault, assetforge) hand off through
// /sso/handoff/<key>. Two "aliases" ('licenses', 'training') are
// tile-only shortcuts that the Portal API resolves to service URLs.
const TILE_META = {
    licenses:    { title: 'Licenses',    tag: 'ELS',           blurb: 'License issuance, revenue, fleet health' },
    training:    { title: 'Training',    tag: 'RTP',           blurb: 'Product & compliance training tracks' },
    marketforge: { title: 'MarketForge', tag: 'Marketing',     blurb: 'Grounded content generation + campaigns' },
    docvault:    { title: 'DocVault',    tag: 'Content Suite', blurb: 'Document management + approval workflow' },
    assetforge:  { title: 'AssetForge',  tag: 'Content Suite', blurb: 'Digital asset management + renditions' },
    ancorh:      { title: 'Ancorh',      tag: 'Product App',   blurb: 'Open the Ancorh EAM/CMMS/EHS app' },
    aegismm:     { title: 'AegisMM',     tag: 'Product App',   blurb: 'Open the AegisMM RAG + KM app' },
};

// The two dashboard sections and what belongs in each:
//
// - SHARED SERVICES (top): admin surfaces owned by RESS/RMP/Content Suite.
//   Licenses is the ONLY place licensing is managed (per Ancorh, per AegisMM,
//   per any future product) — there is no per-product license UI to
//   duplicate. Training/Marketing/Content are the same pattern.
//
// - PRODUCT APPS (bottom): SSO entry points into the actual customer-facing
//   products. Useful for admins who also use these products themselves;
//   noise for pure operators. They are NOT admin surfaces.
//
// This grouping fixes the "why so many product cards" question by making
// the mental model visible: shared services are cross-product; product apps
// are the products themselves.
const SHARED_SERVICES = ['licenses', 'training', 'marketforge', 'docvault', 'assetforge'];
const PRODUCT_APPS    = ['ancorh', 'aegismm', 'uplift', 'ccass', 'provena', 'vaeloq'];

// Which shared-service tiles admins always see (the operator surfaces) —
// regardless of whether they have per-product access. licenses + training
// are the two admins care about even if they don't personally use any product.
const ADMIN_SHARED = ['licenses', 'training'];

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

    // Shared services the user can see = admin's default set + anything
    // from productAccess that lives in the shared-services list.
    const sharedTiles = SHARED_SERVICES.filter(k => (isAdmin && ADMIN_SHARED.includes(k)) || accessible.has(k));
    // Product-app tiles = filtered by what the caller has access to.
    const productTiles = PRODUCT_APPS.filter(k => accessible.has(k));

    const renderTile = (key) => {
        const meta = TILE_META[key] || { title: key, tag: 'Product App', blurb: '' };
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
                {sharedTiles.length > 0 && (
                    <>
                        <h2 className="section-title">Shared services</h2>
                        <p className="section-sub">Cross-product admin surfaces. Licensing, training, marketing, content — managed once for every product.</p>
                        <div className="tile-grid">{sharedTiles.map(renderTile)}</div>
                    </>
                )}

                {productTiles.length > 0 && (
                    <>
                        <h2 className="section-title" style={{ marginTop: 32 }}>Product apps</h2>
                        <p className="section-sub">Jump into a product application with single sign-on.</p>
                        <div className="tile-grid">{productTiles.map(renderTile)}</div>
                    </>
                )}

                {sharedTiles.length === 0 && productTiles.length === 0 && (
                    <p className="section-sub">No workspaces are assigned to your account yet.</p>
                )}
            </main>
        </div>
    );
}
