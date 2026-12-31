import React, { useEffect, useState } from 'react';
import { UserPlus, Users, ShieldCheck } from 'lucide-react';
import { getAuthHeaders } from '../lib/auth';

export function UserManagement() {
  const [users, setUsers] = useState([]);
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState('viewer');
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  const loadUsers = async () => {
    setError('');
    try {
      const response = await fetch('http://localhost:3000/api/v1/auth/users', {
        headers: getAuthHeaders(),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Unable to load users');
      setUsers(data.users || []);
    } catch (err) {
      setError(err.message);
    }
  };

  useEffect(() => {
    loadUsers();
  }, []);

  const inviteUser = async (event) => {
    event.preventDefault();
    setError('');
    setMessage('');
    try {
      const response = await fetch('http://localhost:3000/api/v1/auth/users/invite', {
        method: 'POST',
        headers: getAuthHeaders('application/json'),
        body: JSON.stringify({ username: username.trim(), email: email.trim(), password, role }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Unable to invite user');
      setMessage(data.message);
      setUsername('');
      setEmail('');
      setPassword('');
      setRole('viewer');
      await loadUsers();
    } catch (err) {
      setError(err.message);
    }
  };

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <section className="card app-card">
        <div className="card-body">
          <div className="flex items-start gap-3">
            <div className="rounded-xl bg-indigo-500/15 p-3 text-indigo-300"><UserPlus size={22} /></div>
            <div>
              <h2 className="card-title">Invite a user</h2>
              <p className="text-sm text-slate-400">Choose the role explicitly. The user signs in with the invitation credentials.</p>
            </div>
          </div>

          {error && <div role="alert" className="alert alert-error mt-3">{error}</div>}
          {message && <div role="status" className="alert alert-success mt-3">{message}</div>}

          <form onSubmit={inviteUser} className="mt-4 space-y-4">
            <label className="app-field"><span className="app-label">Username</span><input className="input input-bordered app-control" value={username} onChange={(event) => setUsername(event.target.value)} required /></label>
            <label className="app-field"><span className="app-label">Email</span><input type="email" className="input input-bordered app-control" value={email} onChange={(event) => setEmail(event.target.value)} required /></label>
            <label className="app-field"><span className="app-label">Temporary password</span><input type="password" className="input input-bordered app-control" value={password} onChange={(event) => setPassword(event.target.value)} minLength={8} required /></label>
            <label className="app-field">
              <span className="app-label">Role</span>
              <select className="select select-bordered app-control" value={role} onChange={(event) => setRole(event.target.value)}>
                <option value="viewer">Viewer — read logs and approvals</option>
                <option value="approver">Approver — view and decide approvals</option>
                <option value="operator">Operator — manage workflows and approvals</option>
                <option value="admin">Admin — full platform access and invitations</option>
              </select>
            </label>
            <button type="submit" className="btn btn-primary"><UserPlus size={16} /> Invite user</button>
          </form>
        </div>
      </section>

      <section className="card app-card">
        <div className="card-body">
          <div className="flex items-center gap-3"><div className="rounded-xl bg-emerald-500/15 p-3 text-emerald-300"><Users size={22} /></div><h2 className="card-title">Users</h2></div>
          <div className="mt-4 space-y-2">
            {users.map((user) => (
              <article key={user.username} className="app-panel flex items-center justify-between gap-3 p-3">
                <div><p className="font-semibold">{user.username}</p><p className="text-xs text-slate-400">{user.email || 'No email'}</p></div>
                <span className="badge badge-outline"><ShieldCheck size={12} /> {user.role}</span>
              </article>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}
