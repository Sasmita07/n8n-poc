import { getAuthHeaders, notifyAuthenticationRequired } from '../lib/auth';

/**
 * Custom hook for workflow API interactions
 */
export function useWorkflowApi() {
  const baseUrl = 'http://localhost:3000/api/v1';

  const request = async (path, options = {}) => {
    const response = await fetch(`${baseUrl}${path}`, {
      ...options,
      headers: {
        ...getAuthHeaders(options.body ? 'application/json' : undefined),
        ...options.headers,
      },
    });

    if (response.status === 401) {
      notifyAuthenticationRequired();
    }

    let data;
    try {
      data = await response.json();
    } catch {
      data = null;
    }

    if (!response.ok) {
      throw new Error(
        data?.error ||
          data?.error_description ||
          `Request failed (${response.status})`,
      );
    }
    return data;
  };

  const createWorkflow = async (workflowData) =>
    request('/workflows', {
      method: 'POST',
      body: JSON.stringify(workflowData),
    });

  const listWorkflows = async () => request('/workflows');

  const getWorkflow = async (workflowId) =>
    request(`/workflows/${encodeURIComponent(workflowId)}`);

  const activateWorkflow = async (workflowId) =>
    request(`/workflows/${encodeURIComponent(workflowId)}/activate`, {
      method: 'POST',
      body: JSON.stringify({ data: { versionId: 'v1.0.0' } }),
    });

  const setupEmailWorkflow = async () =>
    request('/setup/email-workflow', {
      method: 'POST',
      body: JSON.stringify({}),
    });

  const setupWebhookWorkflow = async (name) =>
    request('/setup/webhook-workflow', {
      method: 'POST',
      body: JSON.stringify({ name }),
    });

  const setupScheduledWorkflow = async (
    name,
    intervalMinutes,
    mode = 'interval',
    cronExpression,
    startsAt,
  ) =>
    request('/setup/scheduled-workflow', {
      method: 'POST',
      body: JSON.stringify({
        name,
        intervalMinutes,
        mode,
        cronExpression,
        startsAt,
      }),
    });

  const sendEmail = async (emailData) =>
    request('/emails', { method: 'POST', body: JSON.stringify(emailData) });

  const getStates = async () => request('/logs');

  const getState = async (type, id) =>
    request(`/states/${encodeURIComponent(type)}/${encodeURIComponent(id)}`);

  const createApproval = async (approvalData) =>
    request('/approvals', {
      method: 'POST',
      body: JSON.stringify(approvalData),
    });

  const getApprovals = async () => {
    const data = await request('/states');
    return Object.entries(data.states || {})
      .filter(([key]) => key.startsWith('approval:'))
      .map(([key, state]) => ({
        ...state,
        id: state.id || key.slice('approval:'.length),
      }))
      .sort(
        (a, b) =>
          new Date(b.createdAt || b.updatedAt || 0) -
          new Date(a.createdAt || a.updatedAt || 0),
      );
  };

  const updateApprovalDecision = async (
    approvalId,
    decision,
    approver,
    reason,
  ) =>
    request(`/approvals/${encodeURIComponent(approvalId)}/decision`, {
      method: 'POST',
      body: JSON.stringify({ decision, approver, reason }),
    });

  const analyzeAiDecision = async (decisionData) => {
    const data = await request('/ai/decisions', {
      method: 'POST',
      body: JSON.stringify(decisionData),
    });
    return data.result;
  };

  const retryAiDecision = async (decisionId) => {
    const data = await request(
      `/ai/decisions/${encodeURIComponent(decisionId)}/retry`,
      { method: 'POST', body: '{}' },
    );
    return data.result;
  };

  const getHealth = async () => {
    const response = await fetch('http://localhost:3000/health');
    if (!response.ok) throw new Error('Health check failed');
    return response.json();
  };

  const listSchedules = async () => request('/schedules');
  const createSchedule = async (schedule) =>
    request('/schedules', {
      method: 'POST',
      body: JSON.stringify(schedule),
    });
  const pauseSchedule = async (workflowId) =>
    request(`/schedules/${encodeURIComponent(workflowId)}/pause`, {
      method: 'POST',
    });
  const resumeSchedule = async (workflowId) =>
    request(`/schedules/${encodeURIComponent(workflowId)}/resume`, {
      method: 'POST',
    });
  const deleteSchedule = async (workflowId) =>
    request(`/schedules/${encodeURIComponent(workflowId)}`, {
      method: 'DELETE',
    });

  const getNotificationSettings = async (workflowId) =>
    request(`/notifications/settings/${encodeURIComponent(workflowId)}`);
  const saveNotificationSettings = async (workflowId, settings) =>
    request(`/notifications/settings/${encodeURIComponent(workflowId)}`, {
      method: 'PUT',
      body: JSON.stringify(settings),
    });
  const testNotifications = async (workflowId) =>
    request(`/notifications/settings/${encodeURIComponent(workflowId)}/test`, {
      method: 'POST',
    });
  const dispatchNotificationEvent = async (event) =>
    request('/notifications/events', {
      method: 'POST',
      body: JSON.stringify(event),
    });

  return {
    createWorkflow,
    listWorkflows,
    getWorkflow,
    activateWorkflow,
    setupEmailWorkflow,
    setupWebhookWorkflow,
    setupScheduledWorkflow,
    sendEmail,
    getStates,
    getState,
    createApproval,
    getApprovals,
    updateApprovalDecision,
    analyzeAiDecision,
    retryAiDecision,
    getHealth,
    listSchedules,
    createSchedule,
    pauseSchedule,
    resumeSchedule,
    deleteSchedule,
    getNotificationSettings,
    saveNotificationSettings,
    testNotifications,
    dispatchNotificationEvent,
  };
}
