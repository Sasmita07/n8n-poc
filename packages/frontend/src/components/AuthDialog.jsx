import React, { useState } from 'react';
import { LogIn, ShieldCheck, UserRound, LockKeyhole, X } from 'lucide-react';
import { decodeJwt, getServerIdentity, saveAuthSession } from '../lib/auth';

export function AuthDialog({ open, onClose, onAuthenticated, setupRequired = false }) {
  const [method, setMethod] = useState(setupRequired ? 'setup' : 'login');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [email, setEmail] = useState('');
  const [accessToken, setAccessToken] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  if (!open) return null;

  const handleSubmit = async (event) => {
    event.preventDefault();
    setLoading(true);
    setError('');
    setSuccess('');

    try {
      if (method === 'token') {
        const claims = decodeJwt(accessToken.trim());
        if (!claims.sub && !claims.subject && !claims.email) {
          throw new Error('Enter a valid JWT access token');
        }
        const expiresAt = claims.exp ? claims.exp * 1000 : Date.now() + 3600 * 1000;
        const session = {
          accessToken: accessToken.trim(),
          subject: claims.sub || claims.subject || claims.email || 'authenticated-user',
          email: claims.email,
          role: claims.role || 'viewer',
          source: 'jwt',
          expiresAt,
        };
        saveAuthSession(session);
        const identity = await getServerIdentity();
        if (!identity) throw new Error('The JWT was rejected by the automation API');
        const verifiedSession = {
          ...session,
          subject: identity.subject,
          email: identity.email,
          role: identity.role,
          source: identity.source,
        };
        saveAuthSession(verifiedSession);
        onAuthenticated(verifiedSession);
        onClose();
        return;
      }

      if (method === 'setup') {
        if (password !== confirmPassword) throw new Error('Passwords do not match');
        const response = await fetch('http://localhost:3000/api/v1/auth/setup', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ username: username.trim(), password, email: email.trim() }),
        });
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || 'Unable to create the initial account');
        const claims = decodeJwt(data.access_token);
        const expiresAt = claims.exp ? claims.exp * 1000 : Date.now() + 3600 * 1000;
        const session = {
          accessToken: data.access_token,
          subject: claims.sub || username.trim(),
          email: claims.email || email.trim(),
          role: claims.role || 'admin',
          source: 'setup',
          expiresAt,
        };
        saveAuthSession(session);
        const identity = await getServerIdentity();
        if (!identity) throw new Error('The setup session was rejected by the automation API');
        onAuthenticated({ ...session, subject: identity.subject, email: identity.email, role: identity.role, source: identity.source });
        onClose();
        return;
      }

      const response = await fetch('http://localhost:3000/api/v1/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: username.trim(), password }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Invalid username or password');

      const claims = decodeJwt(data.access_token);
      const expiresAt = claims.exp ? claims.exp * 1000 : Date.now() + 3600 * 1000;
      const session = {
        accessToken: data.access_token,
        subject: claims.sub || username.trim(),
        email: claims.email,
        role: claims.role || 'viewer',
        source: 'login',
        expiresAt,
      };
      saveAuthSession(session);
      const identity = await getServerIdentity();
      if (!identity) throw new Error('The login session was rejected by the automation API');
      onAuthenticated({ ...session, subject: identity.subject, email: identity.email, role: identity.role, source: identity.source });
      onClose();
    } catch (err) {
      setError(err.message || 'Unable to authenticate');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
      <section className="card app-card w-full max-w-lg" role="dialog" aria-modal="true" aria-labelledby="auth-title">
        <div className="card-body">
          <div className="flex items-start justify-between gap-4">
            <div className="flex items-start gap-3">
              <div className="rounded-xl bg-emerald-500/15 p-3 text-emerald-300"><ShieldCheck size={22} /></div>
              <div>
                <h2 id="auth-title" className="card-title">Sign in</h2>
                <p className="text-sm text-slate-400">Use your application credentials to access the automation platform.</p>
              </div>
            </div>
            {onClose && (
              <button
                type="button"
                className="btn btn-circle btn-sm shrink-0 border border-white/20 bg-[#20243a] text-white hover:border-white/40 hover:bg-[#2b3049]"
                onClick={onClose}
                aria-label="Close authentication dialog"
                title="Close"
              >
                <X size={18} strokeWidth={2.5} />
              </button>
            )}
          </div>

          {success && <div role="status" className="alert alert-success mt-3">{success}</div>}

          <div className="tabs tabs-boxed mt-4 bg-[#101321]">
            {setupRequired && (
              <button type="button" className={`tab flex-1 ${method === 'setup' ? 'tab-active' : ''}`} onClick={() => setMethod('setup')}>Initial setup</button>
            )}
            <button type="button" className={`tab flex-1 ${method === 'login' ? 'tab-active' : ''}`} onClick={() => setMethod('login')}><UserRound size={15} /> Sign in</button>
          </div>

          {error && <div role="alert" className="alert alert-error mt-2">{error}</div>}

          <form onSubmit={handleSubmit} className="mt-4 space-y-4">
            {method === 'login' ? (
              <>
                <label className="app-field">
                  <span className="app-label">Username</span>
                  <div className="relative">
                    <UserRound className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={16} />
                    <input type="text" autoComplete="username" className="input input-bordered app-control pl-10" value={username} onChange={(event) => setUsername(event.target.value)} placeholder="Enter username" required />
                  </div>
                </label>
                <label className="app-field">
                  <span className="app-label">Password</span>
                  <div className="relative">
                    <LockKeyhole className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={16} />
                    <input type="password" autoComplete="current-password" className="input input-bordered app-control pl-10" value={password} onChange={(event) => setPassword(event.target.value)} placeholder="Enter password" required />
                  </div>
                </label>
              </>
            ) : method === 'setup' ? (
              <>
                <label className="app-field">
                  <span className="app-label">Admin username</span>
                  <input type="text" autoComplete="username" className="input input-bordered app-control" value={username} onChange={(event) => setUsername(event.target.value)} placeholder="admin" required />
                </label>
                <label className="app-field">
                  <span className="app-label">Admin email</span>
                  <input type="email" autoComplete="email" className="input input-bordered app-control" value={email} onChange={(event) => setEmail(event.target.value)} placeholder="admin@example.com" required />
                </label>
                <label className="app-field">
                  <span className="app-label">Password</span>
                  <input type="password" autoComplete="new-password" className="input input-bordered app-control" value={password} onChange={(event) => setPassword(event.target.value)} placeholder="At least 8 characters" required />
                </label>
                <label className="app-field">
                  <span className="app-label">Confirm password</span>
                  <input type="password" autoComplete="new-password" className="input input-bordered app-control" value={confirmPassword} onChange={(event) => setConfirmPassword(event.target.value)} placeholder="Repeat password" required />
                </label>
              </>
            ) : (
              <>
                <label className="app-field">
                  <span className="app-label">Username</span>
                  <div className="relative">
                    <UserRound className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={16} />
                    <input type="text" autoComplete="username" className="input input-bordered app-control pl-10" value={username} onChange={(event) => setUsername(event.target.value)} placeholder="Enter username" required />
                  </div>
                </label>
                <label className="app-field">
                  <span className="app-label">Email</span>
                  <div className="relative">
                    <UserRound className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={16} />
                    <input type="email" autoComplete="email" className="input input-bordered app-control pl-10" value={email} onChange={(event) => setEmail(event.target.value)} placeholder="Enter email" required />
                  </div>
                </label>
                <label className="app-field">
                  <span className="app-label">Password</span>
                  <div className="relative">
                    <LockKeyhole className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={16} />
                    <input type="password" autoComplete="new-password" className="input input-bordered app-control pl-10" value={password} onChange={(event) => setPassword(event.target.value)} placeholder="At least 8 characters" required />
                  </div>
                </label>
                <label className="app-field">
                  <span className="app-label">Confirm password</span>
                  <div className="relative">
                    <LockKeyhole className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={16} />
                    <input type="password" autoComplete="new-password" className="input input-bordered app-control pl-10" value={confirmPassword} onChange={(event) => setConfirmPassword(event.target.value)} placeholder="Repeat password" required />
                  </div>
                </label>
              </>
            )}

            <button type="submit" disabled={loading} className="btn btn-primary w-full gap-2">
              <LogIn size={16} /> {loading ? 'Please wait…' : method === 'setup' ? 'Create admin account' : 'Sign in'}
            </button>
          </form>
        </div>
      </section>
    </div>
  );
}
