import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import './App.css';

// ── RESS SSO landing ────────────────────────────────────────────────────
// Portal's handoff redirects here with #token=<jwt>. Lift the token into
// localStorage under the same key the existing login flow uses, then
// scrub the fragment so a refresh doesn't re-consume a spent token and
// the URL bar doesn't leak it. ELS backend accepts RESS-issued tokens
// alongside its legacy ones (see services/license-server/src/middleware/
// auth.js dual-token path), so this is enough — App's ProtectedRoute
// then treats us as signed in.
(function consumeRessHandoff() {
    if (typeof window === 'undefined' || !window.location.hash) return;
    const params = new URLSearchParams(window.location.hash.slice(1));
    const token = params.get('token');
    if (!token) return;
    localStorage.setItem('token', token);
    const clean = window.location.pathname + window.location.search;
    window.history.replaceState(null, '', clean);
})();

const root = ReactDOM.createRoot(document.getElementById('root'));
root.render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
