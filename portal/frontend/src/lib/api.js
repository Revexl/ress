// Thin fetch wrapper — adds the bearer, decodes JSON, throws on 4xx/5xx
// with a readable message. Every screen calls through here.

import { getToken, clearToken } from './auth.js';

const BASE = '/api';

async function request(path, opts = {}) {
    const headers = { 'Content-Type': 'application/json', ...(opts.headers || {}) };
    const token = getToken();
    if (token) headers.Authorization = `Bearer ${token}`;

    const res = await fetch(`${BASE}${path}`, { ...opts, headers });
    const contentType = res.headers.get('content-type') || '';
    const body = contentType.includes('application/json') ? await res.json() : await res.text();

    if (!res.ok) {
        // 401 anywhere → drop the token and let the router bounce to /login
        // on the next render.
        if (res.status === 401) clearToken();
        const msg = (body && body.error) || `HTTP ${res.status}`;
        const err = new Error(msg);
        err.status = res.status;
        err.body = body;
        throw err;
    }
    return body;
}

export const api = {
    request,   // exposed so pages with ad-hoc endpoints (Admin) don't each rewrap fetch
    login:    (email, password) => request('/auth/login', { method: 'POST', body: JSON.stringify({ email, password }) }),
    me:       () => request('/auth/me'),
    products: () => request('/products'),
    // SSO handoff needs a real browser redirect, not fetch — just build the URL.
    ssoUrl:   (productKey) => `${BASE}/sso/handoff/${productKey}?token=${encodeURIComponent(getToken() || '')}`,
};
