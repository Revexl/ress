// Token storage + the current-user hook.
// LocalStorage is fine for dev; a real deployment moves to an httpOnly
// cookie with a same-site attribute. That's a P4 concern — the surface
// (getToken/setToken/clearToken) stays the same.

const KEY = 'ress.portal.token';

export function getToken() {
    return localStorage.getItem(KEY);
}

export function setToken(token) {
    localStorage.setItem(KEY, token);
}

export function clearToken() {
    localStorage.removeItem(KEY);
}

export function isAuthed() {
    return !!getToken();
}
