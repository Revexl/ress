import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '../lib/api.js';
import { clearToken } from '../lib/auth.js';

// Which tile links to which handoff target. Real products (ancorh,
// aegismm, marketforge, docvault, assetforge) hand off through
// /sso/handoff/<key>. Two "aliases" ('licenses', 'training') are
// tile-only shortcuts that the Portal API resolves to service URLs.
const TILE_META = {
    licenses:    { title: 'Licenses',    tag: 'ELS',           blurb: 'License issuance, revenue, fleet health' },
    training:    { title: 'Training',    tag: 'RTP',           blurb: 'Product & compliance training tracks' },
    ancorh:      { title: 'Ancorh',      tag: 'Product',       blurb: 'EAM / CMMS / EHS platform' },
    aegismm:     { title: 'AegisMM',     tag: 'Product',       blurb: 'Private-first multimodal RAG + KM' },
    marketforge: { title: 'MarketForge', tag: 'Marketing',     blurb: 'Grounded content generation + campaigns' },
    docvault:    { title: 'DocVault',    tag: 'Content Suite', blurb: 'Document management + approval workflow' },
    assetforge:  { title: 'AssetForge',  tag: 'Content Suite', blurb: 'Digital asset management + renditions' },
};

// Tiles the admin always sees regardless of product access — these are
// operator surfaces, not customer products.
const ADMIN_TILES = ['licenses', 'training'];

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
    const productTiles = products.map(p => p.key);
    const tileKeys = [...(isAdmin ? ADMIN_TILES : []), ...productTiles];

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
                    <button className="btn-link" onClick={logout}>Sign out</button>
                </div>
            </header>

            <main className="dashboard">
                <h2 className="section-title">Your workspaces</h2>
                <p className="section-sub">Click a tile to hand off with single-sign-on.</p>

                <div className="tile-grid">
                    {tileKeys.map(key => {
                        const meta = TILE_META[key] || { title: key, tag: 'Product', blurb: '' };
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
                    })}
                </div>
            </main>
        </div>
    );
}
