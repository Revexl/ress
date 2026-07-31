import { Routes, Route, Navigate, Link, useLocation } from 'react-router-dom';
import Catalog from './pages/Catalog.jsx';
import Track from './pages/Track.jsx';
import Lesson from './pages/Lesson.jsx';
import { isAuthed, clearToken } from './lib/api.js';

function RequireAuth({ children }) {
    return isAuthed() ? children : <NoAuth />;
}

function NoAuth() {
    return (
        <div className="empty-shell">
            <div className="empty-card">
                <h1>Not signed in</h1>
                <p>Access this Training Center by logging into the Revexl Portal and clicking the Training tile.</p>
                <a className="btn-primary" href="http://localhost:5173/">Go to Portal</a>
            </div>
        </div>
    );
}

function Topbar() {
    const loc = useLocation();
    // Hide topbar on the NoAuth screen — feels less noisy.
    if (!isAuthed()) return null;
    return (
        <header className="topbar">
            <div className="brand">
                <div className="logo">T</div>
                <div>
                    <div className="brand-title">Revexl Training</div>
                    <div className="brand-sub">Product & compliance tracks</div>
                </div>
            </div>
            <nav className="topbar-nav">
                <Link to="/" className={loc.pathname === '/' ? 'active' : ''}>Catalog</Link>
                <a href="http://localhost:5173/" className="btn-link">Back to Portal</a>
                <button className="btn-link" onClick={() => { clearToken(); window.location.reload(); }}>Sign out</button>
            </nav>
        </header>
    );
}

export default function App() {
    return (
        <div className="shell">
            <Topbar />
            <Routes>
                <Route path="/"                  element={<RequireAuth><Catalog /></RequireAuth>} />
                <Route path="/track/:trackId"    element={<RequireAuth><Track /></RequireAuth>} />
                <Route path="/lesson/:lessonId"  element={<RequireAuth><Lesson /></RequireAuth>} />
                <Route path="*"                  element={<Navigate to="/" replace />} />
            </Routes>
        </div>
    );
}
