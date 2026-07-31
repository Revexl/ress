// RTP fetch wrapper — same shape as portal/frontend/src/lib/api.js so a
// future @ress/frontend-client extraction is straightforward.

const KEY = 'token';

export function getToken()   { return localStorage.getItem(KEY); }
export function setToken(t)  { localStorage.setItem(KEY, t); }
export function clearToken() { localStorage.removeItem(KEY); }
export function isAuthed()   { return !!getToken(); }

async function request(path, opts = {}) {
    const headers = { 'Content-Type': 'application/json', ...(opts.headers || {}) };
    const token = getToken();
    if (token) headers.Authorization = `Bearer ${token}`;
    const res = await fetch(`/api${path}`, { ...opts, headers });
    const type = res.headers.get('content-type') || '';
    const body = type.includes('application/json') ? await res.json() : await res.text();
    if (!res.ok) {
        if (res.status === 401) clearToken();
        const err = new Error(body?.error || `HTTP ${res.status}`);
        err.status = res.status; err.body = body;
        throw err;
    }
    return body;
}

export const api = {
    listTracks:  ()          => request('/tracks'),
    getTrack:    (id)        => request(`/tracks/${id}`),
    getLesson:   (id)        => request(`/lessons/${id}`),
    markLesson:  (id, status, deltaSeconds = 0) =>
        request(`/lessons/${id}/progress`, { method: 'POST', body: JSON.stringify({ status, deltaSeconds }) }),
    enroll:      (trackId)   => request('/enrollments', { method: 'POST', body: JSON.stringify({ trackId }) }),
    myEnrollments: ()        => request('/enrollments/mine'),
};
