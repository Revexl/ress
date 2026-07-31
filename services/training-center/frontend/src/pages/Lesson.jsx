import { useEffect, useState } from 'react';
import { Link, useParams, useNavigate } from 'react-router-dom';
import { api } from '../lib/api.js';

export default function Lesson() {
    const { lessonId } = useParams();
    const nav = useNavigate();
    const [data, setData] = useState(null);
    const [err, setErr] = useState('');
    const [busy, setBusy] = useState(false);

    useEffect(() => {
        api.getLesson(lessonId)
            .then(setData)
            .catch(e => setErr(e.message));
    }, [lessonId]);

    // Best-effort time tracking: send `deltaSeconds` on unload so a
    // learner's reading time counts even if they close the tab. Skips
    // if the tab was open <5s (accidental clicks).
    useEffect(() => {
        const start = Date.now();
        const send = () => {
            const sec = Math.round((Date.now() - start) / 1000);
            if (sec < 5) return;
            const token = localStorage.getItem('token');
            if (!token) return;
            // Beacon so it doesn't block unload.
            navigator.sendBeacon?.(
                `/api/lessons/${lessonId}/progress?token=${encodeURIComponent(token)}`,
                new Blob([JSON.stringify({ status: 'in_progress', deltaSeconds: sec })], { type: 'application/json' })
            );
        };
        window.addEventListener('beforeunload', send);
        return () => { window.removeEventListener('beforeunload', send); send(); };
    }, [lessonId]);

    async function markDone() {
        setBusy(true);
        try {
            await api.markLesson(lessonId, 'completed', 0);
            // Refresh so the "Completed" badge shows up.
            const fresh = await api.getLesson(lessonId);
            setData(fresh);
        } catch (e) { setErr(e.message); }
        finally { setBusy(false); }
    }

    if (err) return <div className="page"><div className="alert">{err}</div></div>;
    if (!data) return <div className="page"><div className="loading">Loading…</div></div>;

    const { lesson, progress } = data;
    const isDone = progress?.status === 'completed';

    return (
        <main className="page">
            <div className="crumbs">
                <Link to="/">Catalog</Link> / <span>Lesson</span>
            </div>

            <article className="lesson-article">
                <h1 className="lesson-h1">{lesson.title}</h1>
                <div className="lesson-body" dangerouslySetInnerHTML={{ __html: lesson.renderedHtml }} />
            </article>

            <div className="lesson-footer">
                <button className="btn-primary" disabled={busy || isDone} onClick={markDone}>
                    {isDone ? '✓ Completed' : busy ? 'Marking…' : 'Mark as complete'}
                </button>
                <button className="btn-secondary" onClick={() => nav(-1)}>Back</button>
            </div>
        </main>
    );
}
