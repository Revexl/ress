import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api } from '../lib/api.js';

export default function Track() {
    const { trackId } = useParams();
    const [data, setData] = useState(null);
    const [err, setErr] = useState('');

    useEffect(() => {
        api.getTrack(trackId)
            .then(setData)
            .catch(e => setErr(e.message));
    }, [trackId]);

    if (err) return <div className="page"><div className="alert">{err}</div></div>;
    if (!data) return <div className="page"><div className="loading">Loading…</div></div>;

    const { track, modules } = data;
    const totalLessons = modules.reduce((n, m) => n + m.lessons.length, 0);
    const completedLessons = modules.reduce(
        (n, m) => n + m.lessons.filter(l => l.progress?.status === 'completed').length, 0
    );
    const pct = totalLessons ? Math.round((completedLessons / totalLessons) * 100) : 0;

    return (
        <main className="page">
            <div className="crumbs"><Link to="/">Catalog</Link> / <span>{track.title}</span></div>
            <h1 className="page-title">{track.title}</h1>
            <p className="page-sub">{track.productName}</p>

            <div className="track-progress">
                <div className="progress-bar-outer">
                    <div className="progress-bar-inner" style={{ width: `${pct}%` }} />
                </div>
                <div className="progress-caption">{completedLessons} / {totalLessons} lessons complete ({pct}%)</div>
            </div>

            {modules.map((m, mi) => (
                <section key={m.id} className="module-block">
                    <h2 className="module-title">
                        <span className="module-num">{mi + 1}.</span> {m.title}
                    </h2>
                    <ol className="lesson-list">
                        {m.lessons.map(l => {
                            const s = l.progress?.status;
                            const badge = s === 'completed' ? 'ok' : s === 'in_progress' ? 'inprog' : null;
                            return (
                                <li key={l.id}>
                                    <Link to={`/lesson/${l.id}`} className="lesson-link">
                                        <span className={`marker marker-${badge || 'none'}`}>
                                            {badge === 'ok' ? '✓' : badge === 'inprog' ? '•' : ''}
                                        </span>
                                        <span className="lesson-title">{l.title}</span>
                                        {l.estMinutes ? <span className="lesson-time">{l.estMinutes} min</span> : null}
                                    </Link>
                                </li>
                            );
                        })}
                    </ol>
                </section>
            ))}
        </main>
    );
}
