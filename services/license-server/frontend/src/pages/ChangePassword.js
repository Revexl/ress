/**
 * ChangePassword.js — Self-service password change.
 *
 * Two modes:
 *   1. Forced change (mustChangePassword=true):
 *      Shown automatically right after login. Cannot navigate away until done.
 *      The backend returns HTTP 428 on any other route, so even direct URL
 *      navigation will bounce back here.
 *
 *   2. Voluntary change:
 *      Accessible from the user menu / profile page at any time.
 *
 * The frontend stores a fresh JWT returned by the backend so the user stays
 * signed in after rotation. All older tokens become invalid (passwordChangedAt
 * gate in auth middleware), which is desired.
 */

import React, { useEffect, useState } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import api from '../api';

export default function ChangePassword() {
    const navigate = useNavigate();
    const location = useLocation();
    const forced = location.state?.forced === true;

    const [currentPassword, setCurrent] = useState('');
    const [newPassword, setNew]         = useState('');
    const [confirm, setConfirm]         = useState('');
    const [policy, setPolicy]           = useState([]);
    const [err, setErr]                 = useState('');
    const [errs, setErrs]               = useState([]);
    const [busy, setBusy]               = useState(false);

    useEffect(() => {
        api.get('/users/policy').then(r => setPolicy(r.data?.policy || [])).catch(() => {});
    }, []);

    async function submit(e) {
        e.preventDefault();
        setErr(''); setErrs([]);
        if (newPassword !== confirm) {
            setErr('New password and confirmation do not match.');
            return;
        }
        setBusy(true);
        try {
            const res = await api.post('/auth/change-password', {
                currentPassword,
                newPassword,
            });
            // Backend issues a fresh token (old ones are now invalid).
            if (res.data?.token) {
                localStorage.setItem('token', res.data.token);
            }
            navigate('/', { replace: true });
        } catch (e2) {
            setErr(e2.response?.data?.error || 'Could not change password.');
            setErrs(e2.response?.data?.errors || []);
        } finally {
            setBusy(false);
        }
    }

    return (
        <div className="login-container">
            <div className="login-card" style={{ maxWidth: 480 }}>
                <h1>Change Password</h1>
                {forced ? (
                    <div className="alert" style={{ background: '#fef3c7', color: '#92400e' }}>
                        You must change your password before continuing. This is required because the password was set during initial setup or by an administrator reset.
                    </div>
                ) : (
                    <p className="login-subtitle">Update your password</p>
                )}

                {err && <div className="alert alert-error">{err}</div>}
                {errs.length > 0 && (
                    <ul style={{ color: '#dc2626', fontSize: 13 }}>{errs.map(e2 => <li key={e2}>{e2}</li>)}</ul>
                )}

                <form onSubmit={submit}>
                    <div className="form-group">
                        <label>Current Password</label>
                        <input type="password" required autoFocus value={currentPassword}
                               onChange={e => setCurrent(e.target.value)} />
                    </div>
                    <div className="form-group">
                        <label>New Password</label>
                        <input type="password" required value={newPassword}
                               onChange={e => setNew(e.target.value)} />
                        {policy.length > 0 && (
                            <ul style={{ fontSize: 12, color: '#6b7280', marginTop: 4 }}>
                                {policy.map(p => <li key={p}>{p}</li>)}
                            </ul>
                        )}
                    </div>
                    <div className="form-group">
                        <label>Confirm New Password</label>
                        <input type="password" required value={confirm}
                               onChange={e => setConfirm(e.target.value)} />
                    </div>
                    <button type="submit" className="btn btn-primary" style={{ width: '100%' }} disabled={busy}>
                        {busy ? 'Updating…' : 'Update Password'}
                    </button>
                </form>
            </div>
        </div>
    );
}
