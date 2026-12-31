import React, { useEffect, useState } from 'react';
import { WorkflowForm } from './components/WorkflowForm';
import { WorkflowList } from './components/WorkflowList';
import { ExecutionLogs } from './components/ExecutionLogs';
import { ApprovalDashboard } from './components/ApprovalDashboard';
import { AiAssistant } from './components/AiAssistant';
import { AuthDialog } from './components/AuthDialog';
import { UserManagement } from './components/UserManagement';
import { clearAuthSession, getAuthSession, getServerIdentity, saveAuthSession } from './lib/auth';

const defaultTabForRole = (role, authenticationEnabled = false) => {
  if (!authenticationEnabled) return 'create';
  if (role === 'viewer') return 'logs';
  if (role === 'approver' ) return 'approvals';
  if (role === 'operator') return 'list';
  return 'create';
};

export default function App() {
  const [refreshTrigger, setRefreshTrigger] = useState(0);
  const [activeTab, setActiveTab] = useState(() => {
    const stored = getAuthSession();
    return defaultTabForRole(stored?.role, true);
  });
  const [approvalWorkflow, setApprovalWorkflow] = useState(null);
  const [session, setSession] = useState(() => getAuthSession());
  const [authDialogOpen, setAuthDialogOpen] = useState(false);
  const [authenticationEnabled, setAuthenticationEnabled] = useState(false);
  const [authStatusLoaded, setAuthStatusLoaded] = useState(false);
  const [setupRequired, setSetupRequired] = useState(false);

  useEffect(() => {
    const openAuth = () => setAuthDialogOpen(true);
    window.addEventListener('n8n-auth-required', openAuth);
    return () => window.removeEventListener('n8n-auth-required', openAuth);
  }, []);

  useEffect(() => {
    fetch('http://localhost:3000/api/v1/auth/status')
      .then((response) => response.json())
      .then((data) => {
        const enabled = Boolean(data.authenticationEnabled);
        setAuthenticationEnabled(enabled);
        setSetupRequired(Boolean(data.setupRequired));
        setAuthStatusLoaded(true);
        if (enabled && !getAuthSession()) setAuthDialogOpen(true);
      })
      .catch(() => {
        setAuthenticationEnabled(false);
        setAuthStatusLoaded(true);
      });
  }, []);

  useEffect(() => {
    if (!session?.accessToken) return;
    getServerIdentity().then((identity) => {
      if (!identity) {
        clearAuthSession();
        setSession(null);
        return;
      }
      const verified = {
        ...session,
        subject: identity.subject,
        email: identity.email,
        role: identity.role,
        source: identity.source,
      };
      saveAuthSession(verified);
      setSession(verified);
    });
  }, []);

  useEffect(() => {
    if (!authStatusLoaded || !authenticationEnabled || !session) return;

    const allowedTabs =
      session.role === 'admin'
        ? ['create', 'list', 'logs', 'ai', 'approvals', 'users']
        : session.role === 'operator'
          ? ['create', 'list', 'logs', 'ai', 'approvals']
          : ['logs', 'approvals'];

    if (!allowedTabs.includes(activeTab)) {
      setActiveTab(defaultTabForRole(session.role, true));
    }
  }, [session, authenticationEnabled, authStatusLoaded, activeTab]);

  const role = session?.role;
  const canManageWorkflows = !authenticationEnabled || role === 'admin' || role === 'operator';
  const canReviewApprovals = !authenticationEnabled || ['admin', 'operator', 'approver', 'viewer'].includes(role);
  const canViewLogs = !authenticationEnabled || ['admin', 'operator', 'approver', 'viewer'].includes(role);

  const handleSignOut = () => {
    clearAuthSession();
    setSession(null);
    setActiveTab('create');
    setAuthDialogOpen(true);
  };

  const handleWorkflowCreated = () => {
    // Trigger refresh of workflow list
    setRefreshTrigger((prev) => prev + 1);
  };

  const handleApprovalCreated = () => {
    setRefreshTrigger((prev) => prev + 1);
    setActiveTab('approvals');
  };

  const handleRequestApproval = (workflow) => {
    setApprovalWorkflow(workflow);
    setActiveTab('approvals');
  };

  if (authenticationEnabled && !session) {
    return (
      <div className="min-h-screen bg-[#0f0f1e] text-white">
        <AuthDialog
          open
          setupRequired={setupRequired}
          onAuthenticated={(nextSession) => {
            setSession(nextSession);
            setActiveTab(defaultTabForRole(nextSession.role, true));
            setAuthDialogOpen(false);
          }}
        />
      </div>
    );
  }

  if (!authStatusLoaded) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#0f0f1e] text-slate-300">
        <div className="loading loading-spinner loading-lg text-primary" />
      </div>
    );
  }

  return (
    <div className="flex flex-col min-h-screen bg-[#0f0f1e] text-white">
      {/* Header navbar */}
      <header className="navbar bg-[#11131f] border border-white/5 px-4 py-3 shadow-lg flex justify-between items-center">
        <div className="flex items-center gap-3">
          <div className="text-3xl">⚡</div>
          <div>
            <h1 className="text-xl font-bold text-white">n8n Automation Gateway</h1>
            <p className="text-[10px] text-slate-400 font-medium">Workflow orchestration · AI recommendations · Human approvals</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <div className="badge badge-info py-3.5 px-3.5 font-extrabold text-[10px] uppercase tracking-wider">
            🔐 POC · Phase 5
          </div>
          {authenticationEnabled && (session ? (
            <button type="button" onClick={handleSignOut} className="btn btn-sm border-white/10 bg-white/5 text-slate-200">
              {session.role?.toUpperCase()} · Sign out
            </button>
          ) : (
            <button type="button" onClick={() => setAuthDialogOpen(true)} className="btn btn-sm btn-outline border-white/15 text-slate-200">
              Sign in
            </button>
          ))}
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-grow max-w-7xl mx-auto w-full px-4 py-8">
        {/* Tab Navigation */}
        <div className="tabs tabs-bordered mb-8 flex flex-wrap gap-1 rounded-lg border border-white/10 bg-[#151827] p-2">
          {canManageWorkflows && (
            <button
              className={`tab text-slate-400 hover:text-white ${activeTab === 'create' ? 'tab-active text-white' : ''}`}
              onClick={() => setActiveTab('create')}
            >
              ✨ Create Workflow
            </button>
          )}
          {canManageWorkflows && (
            <button
              className={`tab text-slate-400 hover:text-white ${activeTab === 'list' ? 'tab-active text-white' : ''}`}
              onClick={() => setActiveTab('list')}
            >
              📋 Workflows
            </button>
          )}
          {canViewLogs && (
            <button
              className={`tab text-slate-400 hover:text-white ${activeTab === 'logs' ? 'tab-active text-white' : ''}`}
              onClick={() => setActiveTab('logs')}
            >
              📊 Execution Logs
            </button>
          )}
          {(!authenticationEnabled || ['admin', 'operator'].includes(role)) ? (
            <button
              className={`tab text-slate-400 hover:text-white ${activeTab === 'ai' ? 'tab-active text-white' : ''}`}
              onClick={() => setActiveTab('ai')}
            >
              🤖 AI Review
            </button>
          ) : null}
          {canReviewApprovals && (
            <button
              className={`tab text-slate-400 hover:text-white ${activeTab === 'approvals' ? 'tab-active text-white' : ''}`}
              onClick={() => setActiveTab('approvals')}
            >
              ✅ Approvals
            </button>
          )}
          {authenticationEnabled && role === 'admin' && (
            <button
              className={`tab text-slate-400 hover:text-white ${activeTab === 'users' ? 'tab-active text-white' : ''}`}
              onClick={() => setActiveTab('users')}
            >
              👥 Users
            </button>
          )}
        </div>

        {/* Tab Content */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Create Workflow */}
          {activeTab === 'create' && (
            <div className="lg:col-span-2">
              <WorkflowForm onWorkflowCreated={handleWorkflowCreated} />
            </div>
          )}

          {/* Workflows List */}
          {activeTab === 'list' && (
            <div className="lg:col-span-2">
              <WorkflowList
                refreshTrigger={refreshTrigger}
                onRequestApproval={handleRequestApproval}
              />
            </div>
          )}

          {/* Execution Logs */}
          {activeTab === 'logs' && (
            <div className="lg:col-span-2">
              <ExecutionLogs />
            </div>
          )}

          {activeTab === 'ai' && (
            <div className="lg:col-span-2">
              <AiAssistant onApprovalCreated={handleApprovalCreated} />
            </div>
          )}

          {activeTab === 'approvals' && (
            <div className="lg:col-span-2">
              <ApprovalDashboard
                initialWorkflow={approvalWorkflow}
                authRole={session?.role}
                authEmail={session?.email}
                authSubject={session?.subject}
              />
            </div>
          )}

          {/* User Management - Admin Only */}
          {activeTab === 'users' && role === 'admin' && (
            <div className="lg:col-span-2">
              <UserManagement />
            </div>
          )}
        </div>

        {/* Quick Stats (Always Visible) */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mt-8">
          <div className="card bg-gradient-to-br from-blue-900/30 to-blue-800/30 border border-blue-500/20">
            <div className="card-body">
              <h3 className="card-title text-sm">Webhooks</h3>
              <p className="text-2xl font-bold text-blue-400">Ready</p>
              <p className="text-xs text-slate-400">Real-time triggers enabled</p>
            </div>
          </div>
          <div className="card bg-gradient-to-br from-green-900/30 to-green-800/30 border border-green-500/20">
            <div className="card-body">
              <h3 className="card-title text-sm">Email Notifications</h3>
              <p className="text-2xl font-bold text-green-400">Ready</p>
              <p className="text-xs text-slate-400">n8n integrated</p>
            </div>
          </div>
          <div className="card bg-gradient-to-br from-purple-900/30 to-purple-800/30 border border-purple-500/20">
            <div className="card-body">
              <h3 className="card-title text-sm">Scheduled Tasks</h3>
              <p className="text-2xl font-bold text-purple-400">Ready</p>
              <p className="text-xs text-slate-400">Cron-based execution</p>
            </div>
          </div>
        </div>

        {/* Documentation Link */}
        <div className="mt-8 p-4 bg-amber-900/20 border border-amber-500/30 rounded-lg">
          <p className="text-sm text-amber-100">
            📖 <strong>Full API documentation</strong> available at{' '}
            <a href="http://localhost:3000/docs" target="_blank" rel="noreferrer" className="link link-warning">
              Swagger UI
            </a>
          </p>
        </div>
      </main>

      {/* Footer */}
      <footer className="bg-[#11131f] border-t border-white/5 text-center py-6 px-4 text-[10px] text-slate-500">
        <p>&copy; 2026 n8n Orchestrator Monorepo | Phase 5: JWT, API key, OAuth-style, and RBAC authentication POC</p>
      </footer>

      {/* Auth Dialog (if applicable) */}
      {authDialogOpen && (
        <AuthDialog
          open={authDialogOpen}
          onClose={() => setAuthDialogOpen(false)}
          onAuthenticated={(nextSession) => setSession(nextSession)}
          setupRequired={setupRequired}
        />
      )}
    </div>
  );
}
