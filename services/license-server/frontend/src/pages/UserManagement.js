/**
 * UserManagement.js — superadmin-only user CRUD page.
 *
 * Lists every License Server operator/admin user with role badges, lockout
 * status, last-login info, and inline actions: edit, reset password, unlock,
 * deactivate. New users are created via a modal that enforces the password
 * policy returned by the backend.
 */

import React, { useEffect, useState, useCallback } from 'react';
import api from '../api';

const ROLES = ['superadmin', 'admin', 'operator', 'auditor', 'viewer'];

const ROLE_STYLE = {
    superadmin: { bg: '#fee2e2', fg: '#991b1b', label: 'Superadmin' },
    admin:      { bg: '#dbeafe', fg: '#1e40af', label: 'Admin' },
    operator:   { bg: '#dcfce7', fg: '#166534', label: 'Operator' },
    auditor:    { bg: '#fef3c7', fg: '#92400e', label: 'Auditor' },
    viewer:     { bg: '#e5e7eb', fg: '#374151', label: 'Viewer' },
};

function fmtDate(d) {
    if (!d) return '—';
    const date = new Date(d);
    return Number.isNaN(date.getTime()) ? '—' : date.toLocaleString();
}

function RoleBadge({ role }) {
    const s = ROLE_STYLE[role] || { bg: '#e5e7eb', fg: '#374151', label: role };
    return (
        <span style={{
            background: s.bg, color: s.fg, padding: '2px 8px', borderRadius: 999,
            fontSize: 11, fontWeight: 600, textTransform: 'uppercase', letterSpacing: 0.3,
        }}>{s.label}</span>
    );
}

function StatusBadge({ user }) {
    if (!user.isActive)  return <span style={{ color: '#6b7280' }}>Disabled</span>;
    if (user.isLocked)   return <span style={{ color: '#dc2626' }}>Locked</span>;
    if (user.mustChangePassword) return <span style={{ color: '#d97706' }}>Must change password</span>;
    return <span style={{ color: '#16a34a' }}>Active</span>;
}

// ── Create modal ─────────────────────────────────────────────────────────────
function CreateUserModal({ onClose, onCreated, policy }) {
    const [form, setForm]   = useState({ username: '', fullName: '', role: 'viewer', password: '' });
    const [err, setErr]     = useState('');
    const [errs, setErrs]   = useState([]);
    const [busy, setBusy]   = useState(false);

    async function submit(e) {
        e.preventDefault();
        setErr(''); setErrs([]); setBusy(true);
        try {
            const res = await api.post('/users', form);
            onCreated(res.data);
        } catch (e2) {
            setErr(e2.response?.data?.error || 'Failed to create user');
            setErrs(e2.response?.data?.errors || []);
        } finally {
            setBusy(false);
        }
    }

    return (
        <div className="modal-backdrop" onClick={onClose}>
            <div className="modal-card" onClick={e => e.stopPropagation()}>
                <h2>Create User</h2>
                <form onSubmit={submit}>
                    <div className="form-group">
                        <label>Email (username) *</label>
                        <input type="email" required value={form.username}
                               onChange={e => setForm(f => ({ ...f, username: e.target.value }))}
                               placeholder="someone@yourcompany.com" autoFocus />
                    </div>
                    <div className="form-group">
                        <label>Full Name</label>
                        <input type="text" value={form.fullName}
                               onChange={e => setForm(f => ({ ...f, fullName: e.target.value }))} />
                    </div>
                    <div className="form-group">
                        <label>Role *</label>
                        <select value={form.role} onChange={e => setForm(f => ({ ...f, role: e.target.value }))}>
                            {ROLES.map(r => <option key={r} value={r}>{ROLE_STYLE[r].label}</option>)}
                        </select>
                    </div>
                    <div className="form-group">
                        <label>Initial Password *</label>
                        <input type="text" required value={form.password}
                               onChange={e => setForm(f => ({ ...f, password: e.target.value }))} />
                        {policy?.length > 0 && (
                            <ul style={{ fontSize: 12, color: '#6b7280', marginTop: 4 }}>
                                {policy.map(p => <li key={p}>{p}</li>)}
                            </ul>
                        )}
                    </div>
                    {err && <div className="alert alert-error">{err}</div>}
                    {errs.length > 0 && (
                        <ul style={{ color: '#dc2626', fontSize: 13 }}>{errs.map(e2 => <li key={e2}>{e2}</li>)}</ul>
                    )}
                    <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
                        <button type="button" className="btn" onClick={onClose} disabled={busy}>Cancel</button>
                        <button type="submit" className="btn btn-primary" disabled={busy}>{busy ? 'Creating…' : 'Create'}</button>
                    </div>
                </form>
            </div>
        </div>
    );
}

// ── Reset-password result modal ──────────────────────────────────────────────
function ResetResultModal({ tempPassword, onClose }) {
    return (
        <div className="modal-backdrop" onClick={onClose}>
            <div className="modal-card" onClick={e => e.stopPropagation()}>
                <h2>Password Reset</h2>
                <p>Share this temporary password with the user. They will be required to change it on next login.</p>
                <div style={{
                    fontFamily: 'monospace', background: '#f3f4f6', padding: 12, borderRadius: 6,
                    fontSize: 16, fontWeight: 600, letterSpacing: 1, wordBreak: 'break-all', margin: '12px 0',
                }}>{tempPassword}</div>
                <button className="btn btn-primary" onClick={onClose}>I have copied it</button>
            </div>
        </div>
    );
}

// ── Main page ────────────────────────────────────────────────────────────────
export default function UserManagement() {
    const [users, setUsers]   = useState([]);
    const [me, setMe]         = useState(null);
    const [loading, setLoad]  = useState(true);
    const [err, setErr]       = useState('');
    const [showCreate, setShowCreate] = useState(false);
    const [tempPwd, setTempPwd] = useState(null);
    const [policy, setPolicy]   = useState([]);

    const load = useCallback(async () => {
        setLoad(true);
        setErr('');
        try {
            const [u, meRes, pol] = await Promise.all([
                api.get('/users'),
                api.get('/auth/me'),
                api.get('/users/policy'),
            ]);
            setUsers(u.data);
            setMe(meRes.data);
            setPolicy(pol.data?.policy || []);
        } catch (e) {
            setErr(e.response?.data?.error || e.message);
        } finally {
            setLoad(false);
        }
    }, []);

    useEffect(() => { load(); }, [load]);

    async function changeRole(user, newRole) {
        if (newRole === user.role) return;
        if (!window.confirm(`Change ${user.username}'s role from ${user.role} to ${newRole}?`)) return;
        try {
            await api.put(`/users/${user._id}`, { role: newRole });
            load();
        } catch (e) {
            alert(e.response?.data?.error || 'Could not change role');
        }
    }

    async function toggleActive(user) {
        const next = !user.isActive;
        if (!window.confirm(`${next ? 'Enable' : 'Disable'} ${user.username}?`)) return;
        try {
            await api.put(`/users/${user._id}`, { isActive: next });
            load();
        } catch (e) {
            alert(e.response?.data?.error || 'Could not update');
        }
    }

    async function resetPassword(user) {
        if (!window.confirm(`Reset password for ${user.username}? They will be forced to change it on next login.`)) return;
        try {
            const res = await api.post(`/users/${user._id}/reset-password`);
            setTempPwd(res.data?.temporaryPassword || null);
            load();
        } catch (e) {
            alert(e.response?.data?.error || 'Could not reset password');
        }
    }

    async function unlockUser(user) {
        try {
            await api.post(`/users/${user._id}/unlock`);
            load();
        } catch (e) {
            alert(e.response?.data?.error || 'Could not unlock');
        }
    }

    async function deleteUser(user) {
        if (!window.confirm(`Deactivate ${user.username}? This is a soft delete — they will no longer be able to sign in.`)) return;
        try {
            await api.delete(`/users/${user._id}`);
            load();
        } catch (e) {
            alert(e.response?.data?.error || 'Could not deactivate');
        }
    }

    const canManage = me?.role === 'superadmin';

    if (loading) return <div className="page-content"><p>Loading…</p></div>;

    return (
        <div className="page-content">
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16 }}>
                <div>
                    <h1>Users</h1>
                    <p style={{ color: '#6b7280', margin: 0 }}>
                        License Server operators and administrators. Distinct from platform tenant users.
                    </p>
                </div>
                {canManage && (
                    <button className="btn btn-primary" onClick={() => setShowCreate(true)}>+ New User</button>
                )}
            </div>

            {err && <div className="alert alert-error">{err}</div>}
            {!canManage && (
                <div className="alert" style={{ background: '#fef3c7', color: '#92400e' }}>
                    Read-only view — only superadmins can create or modify users.
                </div>
            )}

            <table className="data-table" style={{ width: '100%' }}>
                <thead>
                    <tr>
                        <th>User</th>
                        <th>Role</th>
                        <th>Status</th>
                        <th>Last Login</th>
                        <th>Failed Logins</th>
                        <th style={{ textAlign: 'right' }}>Actions</th>
                    </tr>
                </thead>
                <tbody>
                    {users.map(u => {
                        const isSelf = me && String(me.id) === String(u._id);
                        return (
                            <tr key={u._id}>
                                <td>
                                    <div style={{ fontWeight: 600 }}>{u.username} {isSelf && <span style={{ color: '#6b7280', fontWeight: 400 }}>(you)</span>}</div>
                                    {u.fullName && <div style={{ fontSize: 12, color: '#6b7280' }}>{u.fullName}</div>}
                                </td>
                                <td>
                                    {canManage && !isSelf ? (
                                        <select value={u.role} onChange={e => changeRole(u, e.target.value)}>
                                            {ROLES.map(r => <option key={r} value={r}>{ROLE_STYLE[r].label}</option>)}
                                        </select>
                                    ) : <RoleBadge role={u.role} />}
                                </td>
                                <td><StatusBadge user={u} /></td>
                                <td style={{ fontSize: 12, color: '#374151' }}>
                                    {fmtDate(u.lastLoginAt)}
                                    {u.lastLoginIP && <div style={{ color: '#9ca3af' }}>{u.lastLoginIP}</div>}
                                </td>
                                <td>{u.failedLoginCount || 0}</td>
                                <td style={{ textAlign: 'right' }}>
                                    {canManage && (
                                        <>
                                            <button className="btn btn-sm" onClick={() => resetPassword(u)}>Reset PW</button>
                                            {u.isLocked && (
                                                <button className="btn btn-sm" onClick={() => unlockUser(u)} style={{ marginLeft: 4 }}>Unlock</button>
                                            )}
                                            {!isSelf && (
                                                <button className="btn btn-sm" onClick={() => toggleActive(u)} style={{ marginLeft: 4 }}>
                                                    {u.isActive ? 'Disable' : 'Enable'}
                                                </button>
                                            )}
                                            {!isSelf && u.isActive && (
                                                <button className="btn btn-sm btn-danger" onClick={() => deleteUser(u)} style={{ marginLeft: 4 }}>Delete</button>
                                            )}
                                        </>
                                    )}
                                </td>
                            </tr>
                        );
                    })}
                </tbody>
            </table>

            {showCreate && (
                <CreateUserModal
                    onClose={() => setShowCreate(false)}
                    onCreated={() => { setShowCreate(false); load(); }}
                    policy={policy}
                />
            )}
            {tempPwd && (
                <ResetResultModal tempPassword={tempPwd} onClose={() => setTempPwd(null)} />
            )}
        </div>
    );
}
