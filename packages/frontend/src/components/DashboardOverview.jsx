import React, { useEffect, useState } from 'react';
import { Activity, CheckCircle2, Clock3, GitBranch, RefreshCw, Workflow } from 'lucide-react';
import { useWorkflowApi } from '../hooks/useWorkflowApi';

export function DashboardOverview({ onNavigate }) {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [summary, setSummary] = useState({
    health: null,
    workflows: [],
    logs: [],
    approvals: [],
  });
  const { getHealth, listWorkflows, getStates, getApprovals } = useWorkflowApi();

  const refresh = async () => {
    setLoading(true);
    setError('');
    const results = await Promise.allSettled([
      getHealth(),
      listWorkflows(),
      getStates(),
      getApprovals(),
    ]);

    const health = results[0].status === 'fulfilled' ? results[0].value : null;
    const workflowData = results[1].status === 'fulfilled' ? results[1].value : null;
    const workflowResult = workflowData?.result;
    const workflows = Array.isArray(workflowResult)
      ? workflowResult
      : Array.isArray(workflowResult?.data)
        ? workflowResult.data
        : [];
    const logData = results[2].status === 'fulfilled' ? results[2].value : null;
    const logs = Array.isArray(logData?.logs)
      ? logData.logs
      : Array.isArray(logData?.result)
        ? logData.result
        : Object.values(logData?.states || {});
    const approvals = results[3].status === 'fulfilled' ? results[3].value : [];

    if (results.some((result) => result.status === 'rejected')) {
      setError('Some dashboard data could not be loaded. Review the affected page for details.');
    }
    setSummary({ health, workflows, logs, approvals });
    setLoading(false);
  };

  useEffect(() => {
    refresh();
  }, []);

  const activeWorkflows = summary.workflows.filter((workflow) => workflow.active).length;
  const pendingApprovals = summary.approvals.filter((approval) => approval.status === 'pending').length;
  const recentFailures = summary.logs.filter((log) => ['error', 'failed'].includes(String(log.status || '').toLowerCase())).length;

  const cards = [
    {
      label: 'Workflows',
      value: summary.workflows.length,
      detail: `${activeWorkflows} active`,
      icon: Workflow,
      tone: 'text-blue-300 bg-blue-500/15',
      tab: 'list',
    },
    {
      label: 'Pending approvals',
      value: pendingApprovals,
      detail: `${summary.approvals.length} total`,
      icon: Clock3,
      tone: 'text-amber-300 bg-amber-500/15',
      tab: 'approvals',
    },
    {
      label: 'Recent executions',
      value: summary.logs.length,
      detail: `${recentFailures} failures`,
      icon: Activity,
      tone: 'text-violet-300 bg-violet-500/15',
      tab: 'logs',
    },
    {
      label: 'Service health',
      value: summary.health?.status === 'healthy' ? 'Healthy' : 'Unknown',
      detail: summary.health?.uptime ? `${Math.floor(summary.health.uptime / 60)}m uptime` : 'Health check unavailable',
      icon: CheckCircle2,
      tone: 'text-emerald-300 bg-emerald-500/15',
      tab: 'logs',
    },
  ];

  return (
    <div className="space-y-6">
      <section className="card app-card">
        <div className="card-body">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <p className="text-xs font-bold uppercase tracking-[0.18em] text-indigo-300">Operations overview</p>
              <h2 className="mt-1 text-2xl font-bold">Automation status</h2>
              <p className="mt-1 text-sm text-slate-400">Workflow, execution, approval, and service status across the gateway.</p>
            </div>
            <button type="button" onClick={refresh} disabled={loading} className="btn btn-sm btn-outline gap-2">
              <RefreshCw size={14} className={loading ? 'animate-spin' : ''} /> Refresh
            </button>
          </div>

          {error && <div role="alert" className="alert alert-warning mt-4">{error}</div>}

          {loading ? (
            <div className="mt-5 grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
              {[1, 2, 3, 4].map((item) => <div key={item} className="skeleton h-32 w-full" />)}
            </div>
          ) : (
            <div className="mt-5 grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
              {cards.map((card) => {
                const Icon = card.icon;
                return (
                  <button
                    key={card.label}
                    type="button"
                    onClick={() => onNavigate(card.tab)}
                    className="app-panel text-left p-4 transition hover:-translate-y-0.5 hover:border-indigo-400/30"
                  >
                    <div className="flex items-center justify-between gap-3">
                      <div className={`rounded-xl p-2.5 ${card.tone}`}><Icon size={20} /></div>
                      <GitBranch size={16} className="text-slate-600" />
                    </div>
                    <p className="mt-4 text-xs uppercase tracking-wider text-slate-400">{card.label}</p>
                    <p className="mt-1 text-2xl font-bold">{card.value}</p>
                    <p className="mt-1 text-xs text-slate-500">{card.detail}</p>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </section>

      <section className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="card app-card">
          <div className="card-body">
            <h2 className="card-title">Recent workflows</h2>
            {summary.workflows.length === 0 ? (
              <p className="py-6 text-sm text-slate-400">No workflows returned by n8n.</p>
            ) : (
              <div className="mt-3 space-y-2">
                {summary.workflows.slice(0, 5).map((workflow) => (
                  <button key={workflow.id} type="button" onClick={() => onNavigate('list')} className="app-panel flex w-full items-center justify-between gap-3 p-3 text-left">
                    <span className="truncate font-medium">{workflow.name || workflow.id}</span>
                    <span className={`badge ${workflow.active ? 'badge-success' : 'badge-warning'}`}>{workflow.active ? 'Active' : 'Inactive'}</span>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>

        <div className="card app-card">
          <div className="card-body">
            <h2 className="card-title">Recent approvals</h2>
            {summary.approvals.length === 0 ? (
              <p className="py-6 text-sm text-slate-400">No approval requests yet.</p>
            ) : (
              <div className="mt-3 space-y-2">
                {summary.approvals.slice(0, 5).map((approval) => (
                  <button key={approval.id} type="button" onClick={() => onNavigate('approvals')} className="app-panel flex w-full items-center justify-between gap-3 p-3 text-left">
                    <span className="min-w-0 truncate font-medium">{approval.subject || approval.id}</span>
                    <span className={`badge ${approval.status === 'approved' ? 'badge-success' : approval.status === 'rejected' ? 'badge-error' : 'badge-warning'}`}>{approval.status || 'pending'}</span>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      </section>
    </div>
  );
}
