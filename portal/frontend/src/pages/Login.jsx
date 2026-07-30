import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '../lib/api.js';
import { setToken } from '../lib/auth.js';

export default function Login() {
    const nav = useNavigate();
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [busy, setBusy] = useState(false);
    const [err, setErr] = useState('');

    async function submit(e) {
        e.preventDefault();
        setBusy(true);
        setErr('');
        try {
            const { token } = await api.login(email, password);
            setToken(token);
            nav('/', { replace: true });
        } catch (e) {
            setErr(e.message || 'Login failed.');
        } finally {
            setBusy(false);
        }
    }

    return (
        <div className="login-shell">
            <form className="login-card" onSubmit={submit}>
                <div className="login-brand">
                    <div className="login-logo">R</div>
                    <div>
                        <h1 className="login-title">Revexl Portal</h1>
                        <p className="login-subtitle">Enterprise Shared Services</p>
                    </div>
                </div>

                <label className="field">
                    <span>Email</span>
                    <input
                        type="email"
                        autoComplete="username"
                        required
                        value={email}
                        onChange={e => setEmail(e.target.value)}
                        autoFocus
                    />
                </label>

                <label className="field">
                    <span>Password</span>
                    <input
                        type="password"
                        autoComplete="current-password"
                        required
                        value={password}
                        onChange={e => setPassword(e.target.value)}
                    />
                </label>

                {err && <div className="alert">{err}</div>}

                <button type="submit" className="btn-primary" disabled={busy || !email || !password}>
                    {busy ? 'Signing in…' : 'Sign in'}
                </button>

                <p className="login-hint">
                    First-time setup? See <code>ADMIN_EMAIL</code> / <code>ADMIN_PASSWORD</code> in <code>ress/.env</code>.
                </p>
            </form>
        </div>
    );
}
