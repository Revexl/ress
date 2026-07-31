import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../lib/api.js';

export default function Catalog() {
    const [tracks, setTracks] = useState(null);
    const [err, setErr] = useState('');

    useEffect(() => {
        api.listTracks()
            .then(r => setTracks(r.tracks))
            .catch(e => {
                // 401 = stale token; api.js has already cleared it. Reload
                // so App.jsx's RequireAuth re-checks and renders the NoAuth
                // screen (with a Portal link) instead of stranding a broken
                // catalog with a red error banner.
                if (e.status === 401) { window.location.reload(); return; }
                setErr(e.message);
            });
    }, []);

    async function enroll(trackId) {
        try {
            await api.enroll(trackId);
            const r = await api.listTracks();
            setTracks(r.tracks);
        } catch (e) { setErr(e.message); }
    }

    if (err) return <div className="page"><div className="alert">{err}</div></div>;
    if (!tracks) return <div className="page"><div className="loading">Loading…</div></div>;

    // Group by product so the catalog reads as "Ancorh training / AegisMM training".
    const byProduct = {};
    for (const t of tracks) {
        (byProduct[t.productKey] ||= { name: t.productName, tracks: [] }).tracks.push(t);
    }

    return (
        <main className="page">
            <h1 className="page-title">Training Catalog</h1>
            <p className="page-sub">Product tracks and compliance tracks available to you.</p>

            {Object.entries(byProduct).map(([productKey, group]) => (
                <section key={productKey} className="product-section">
                    <h2 className="section-title">{group.name}</h2>
                    <div className="track-grid">
                        {group.tracks.map(t => (
                            <div key={t.id} className="track-card">
                                <div className="track-head">
                                    <h3 className="track-title">{t.title}</h3>
                                    {t.enrolled && <span className="chip chip-ok">Enrolled</span>}
                                </div>
                                <div className="track-stats">
                                    <span>{t.moduleCount} modules</span>
                                    <span>·</span>
                                    <span>{t.lessonCount} lessons</span>
                                    {t.estimatedHours ? <><span>·</span><span>{t.estimatedHours}h</span></> : null}
                                </div>
                                <div className="track-actions">
                                    <Link to={`/track/${t.id}`} className="btn-primary">Open</Link>
                                    {!t.enrolled && (
                                        <button className="btn-secondary" onClick={() => enroll(t.id)}>Enroll</button>
                                    )}
                                </div>
                            </div>
                        ))}
                    </div>
                </section>
            ))}
        </main>
    );
}
