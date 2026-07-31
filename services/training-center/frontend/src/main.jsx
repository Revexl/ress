import React from 'react';
import ReactDOM from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import App from './App.jsx';
import './styles.css';

// ── RESS SSO landing ────────────────────────────────────────────────────
// Portal handoff arrives with #token=<jwt>. Same pattern as ELS's
// consumer at services/license-server/frontend/src/index.js — lift the
// token into localStorage, then scrub the fragment so a refresh doesn't
// re-consume a spent token and the URL bar doesn't leak it.
(function consumeRessHandoff() {
    if (typeof window === 'undefined' || !window.location.hash) return;
    const params = new URLSearchParams(window.location.hash.slice(1));
    const token = params.get('token');
    if (!token) return;
    localStorage.setItem('token', token);
    const clean = window.location.pathname + window.location.search;
    window.history.replaceState(null, '', clean);
})();

ReactDOM.createRoot(document.getElementById('root')).render(
    <React.StrictMode>
        <BrowserRouter>
            <App />
        </BrowserRouter>
    </React.StrictMode>,
);
