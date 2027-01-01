import React, { useEffect, useState } from 'react';
import { WorkflowForm } from './components/WorkflowForm';
import { WorkflowList } from './components/WorkflowList';
import { ExecutionLogs } from './components/ExecutionLogs';
import { ApprovalDashboard } from './components/ApprovalDashboard';
import { AiAssistant } from './components/AiAssistant';
import { AuthDialog } from './components/AuthDialog';
import { UserManagement } from './components/UserManagement';
import { DashboardOverview } from './components/DashboardOverview';
import { ScheduleManager } from './components/ScheduleManager';
import { NotificationManager } from './components/NotificationManager';
import { clearAuthSession, getAuthSession, getServerIdentity, saveAuthSession } from './lib/auth';

const defaultTabForRole = (role, authenticationEnabled = false) => {
  if (!authenticationEnabled) return 'overview';
  if (role === 'viewer') return 'logs';
  if (role === 'approver' ) return 'approvals';
  if (role === 'operator') return 'overview';
  return 'overview';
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
        ? ['overview', 'create', 'list', 'logs', 'ai', 'approvals', 'users', 'schedules', 'notifications']
        : session.role === 'operator'
          ? ['overview', 'create', 'list', 'logs', 'ai', 'approvals', 'schedules', 'notifications']
          : ['overview', 'logs', 'approvals'];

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
            📊 POC · Phase 9
          </div>
          {authenticationEnabled && (session ? (
            <button type="button" onClick={handleSignOut} className="btn btn-sm border-white/10 bg-white/5 text-slate-200">
              {session.role?.toUpperCase()} · Sign out
            </button>
          ) : (
            <button type="button" onClick={() => setAuthDialogOpen(true)} className="btn btn-sm border-white/10 bg-white/5 text-slate-200">
              Sign in
            </button>
          ))}
        </div>
      </header>

      {/* Main content */}
      <div className="flex-1 flex flex-col overflow-hidden md:flex-row">
        <nav className="flex md:hidden gap-2 overflow-x-auto border-b border-white/5 bg-[#11131f] p-2">
          <button className="btn btn-sm shrink-0" onClick={() => setActiveTab('overview')}>Overview</button>
          {canManageWorkflows && <button className="btn btn-sm shrink-0" onClick={() => setActiveTab('create')}>Create</button>}
          {canManageWorkflows && <button className="btn btn-sm shrink-0" onClick={() => setActiveTab('list')}>Workflows</button>}
          {canManageWorkflows && <button className="btn btn-sm shrink-0" onClick={() => setActiveTab('schedules')}>Schedules</button>}
          {canViewLogs && <button className="btn btn-sm shrink-0" onClick={() => setActiveTab('logs')}>Logs</button>}
          {canReviewApprovals && <button className="btn btn-sm shrink-0" onClick={() => setActiveTab('approvals')}>Approvals</button>}
          {(!authenticationEnabled || ['admin', 'operator'].includes(role)) && <button className="btn btn-sm shrink-0" onClick={() => setActiveTab('ai')}>AI Review</button>}
          {role === 'admin' && <button className="btn btn-sm shrink-0" onClick={() => setActiveTab('users')}>Users</button>}
          {canManageWorkflows && <button className="btn btn-sm shrink-0" onClick={() => setActiveTab('notifications')}>Notifications</button>}
        </nav>

        <div className="flex-1 flex flex-col overflow-hidden md:flex-row">
          <nav className="bg-[#11131f] border-r border-white/5 w-64 p-4 hidden md:flex flex-col">
            <div className="flex-1">
              <div className="text-xs font-semibold text-slate-400 uppercase mb-2">Dashboard</div>
              <button
                onClick={() => setActiveTab('overview')}
                className={`flex items-center gap-3 w-full p-2 rounded-md transition-all duration-200 ${
                  activeTab === 'overview' ? 'bg-white/10 text-white' : 'text-slate-400 hover:bg-white/5'
                }`}
              >
                <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 3h18M3 12h18M3 21h18" />
                </svg>
                Overview
              </button>
              {canManageWorkflows && <div className="text-xs font-semibold text-slate-400 uppercase mt-4 mb-2">Workflows</div>}
              {canManageWorkflows && <button
                onClick={() => setActiveTab('create')}
                className={`flex items-center gap-3 w-full p-2 rounded-md transition-all duration-200 ${
                  activeTab === 'create' ? 'bg-white/10 text-white' : 'text-slate-400 hover:bg-white/5'
                }`}
              >
                <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
                </svg>
                Create Workflow
              </button>}
              {canManageWorkflows && <button
                onClick={() => setActiveTab('list')}
                className={`flex items-center gap-3 w-full p-2 rounded-md transition-all duration-200 ${
                  activeTab === 'list' ? 'bg-white/10 text-white' : 'text-slate-400 hover:bg-white/5'
                }`}
              >
                <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 12h16m-7 6h7" />
                </svg>
                My Workflows
              </button>}
              {canManageWorkflows && <button
                onClick={() => setActiveTab('schedules')}
                className={`flex items-center gap-3 w-full p-2 rounded-md transition-all duration-200 ${
                  activeTab === 'schedules' ? 'bg-white/10 text-white' : 'text-slate-400 hover:bg-white/5'
                }`}
              >
                <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M16 4h2a2 2 0 012 2v2m-4-4v2a2 2 0 01-2 2H8a2 2 0 01-2-2V6a2 2 0 012-2h2m8 8h2a2 2 0 012 2v2m-4-4v2a2 2 0 01-2 2h-2a2 2 0 01-2-2v-2m8 0a2 2 0 01-2 2h-2a2 2 0 01-2-2v-2m8 0a2 2 0 01-2 2h-2a2 2 0 01-2-2v-2" />
                </svg>
                Schedules
              </button>}
              <div className="text-xs font-semibold text-slate-400 uppercase mt-4 mb-2">Approvals</div>
              <button
                onClick={() => setActiveTab('approvals')}
                className={`flex items-center gap-3 w-full p-2 rounded-md transition-all duration-200 ${
                  activeTab === 'approvals' ? 'bg-white/10 text-white' : 'text-slate-400 hover:bg-white/5'
                }`}
              >
                <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v8m4-4H8" />
                </svg>
                Approvals
              </button>
              <div className="text-xs font-semibold text-slate-400 uppercase mt-4 mb-2">Logs</div>
              <button
                onClick={() => setActiveTab('logs')}
                className={`flex items-center gap-3 w-full p-2 rounded-md transition-all duration-200 ${
                  activeTab === 'logs' ? 'bg-white/10 text-white' : 'text-slate-400 hover:bg-white/5'
                }`}
              >
                <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 7h18M3 12h18m-7 5h7" />
                </svg>
                Execution Logs
              </button>
            </div>
            {(!authenticationEnabled || ['admin', 'operator'].includes(role)) && (
              <div className="mt-4">
                <div className="text-xs font-semibold text-slate-400 uppercase mb-2">AI Review</div>
                <button
                  onClick={() => setActiveTab('ai')}
                  className={`flex items-center gap-3 w-full p-2 rounded-md transition-all duration-200 ${activeTab === 'ai' ? 'bg-white/10 text-white' : 'text-slate-400 hover:bg-white/5'}`}
                >
                  AI Review
                </button>
              </div>
            )}
            {role === 'admin' && (
              <div className="mt-4">
                <div className="text-xs font-semibold text-slate-400 uppercase mb-2">Admin</div>
                <button
                  onClick={() => setActiveTab('users')}
                  className={`flex items-center gap-3 w-full p-2 rounded-md transition-all duration-200 ${
                    activeTab === 'users' ? 'bg-white/10 text-white' : 'text-slate-400 hover:bg-white/5'
                  }`}
                >
                  <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M16 4h2a2 2 0 012 2v2m-4-4v2a2 2 0 01-2 2H8a2 2 0 01-2-2V6a2 2 0 012-2h2m8 8h2a2 2 0 012 2v2m-4-4v2a2 2 0 01-2 2h-2a2 2 0 01-2-2v-2m8 0a2 2 0 01-2 2h-2a2 2 0 01-2-2v-2m8 0a2 2 0 01-2 2h-2a2 2 0 01-2-2v-2" />
                  </svg>
                  User Management
                </button>
              </div>
            )}
          </nav>

          <main className="flex-1 p-4 overflow-auto">
            {activeTab === 'overview' && (
              <div className="lg:col-span-2">
                <DashboardOverview onNavigate={setActiveTab} />
              </div>
            )}
            {activeTab === 'create' && (
              <WorkflowForm onWorkflowCreated={handleWorkflowCreated} />
            )}
            {activeTab === 'list' && (
              <WorkflowList refreshTrigger={refreshTrigger} onRequestApproval={handleRequestApproval} />
            )}
            {activeTab === 'logs' && <ExecutionLogs />}
            {activeTab === 'approvals' && (
              <ApprovalDashboard onApprovalCreated={handleApprovalCreated} />
            )}
            {activeTab === 'ai' && <AiAssistant />}
            {activeTab === 'users' && role === 'admin' && <UserManagement />}
            {activeTab === 'schedules' && <ScheduleManager />}
            {activeTab === 'notifications' && <NotificationManager />}
          </main>
        </div>
      </div>
      {/* Footer branding */}
      <footer className="bg-[#11131f] border-t border-white/5 p-4 text-center text-xs text-slate-400">
        <p>&copy; 2026 n8n Orchestrator Monorepo | Phase 9: Scheduling and notification POC</p>
      </footer>
    </div>
  );
}
