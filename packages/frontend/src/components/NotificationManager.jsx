import React, { useEffect, useState } from 'react';
import { useWorkflowApi } from '../hooks/useWorkflowApi';

export function NotificationManager() {
  const [workflows, setWorkflows] = useState([]);
  const [workflowId, setWorkflowId] = useState('');
  const [enabled, setEnabled] = useState(true);
  const [channels, setChannels] = useState(['email']);
  const [emailRecipients, setEmailRecipients] = useState('');
  const [slackWebhookUrl, setSlackWebhookUrl] = useState('');
  const [teamsWebhookUrl, setTeamsWebhookUrl] = useState('');
  const [discordWebhookUrl, setDiscordWebhookUrl] = useState('');
  const [notifyOnCompleted, setNotifyOnCompleted] = useState(true);
  const [notifyOnFailed, setNotifyOnFailed] = useState(true);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const { listWorkflows, getNotificationSettings, saveNotificationSettings, testNotifications, dispatchNotificationEvent } = useWorkflowApi();

  useEffect(() => {
    listWorkflows().then((data) => {
      const items = Array.isArray(data.workflows) ? data.workflows : Array.isArray(data.result) ? data.result : [];
      setWorkflows(items);
    }).catch((err) => setError(err.message));
  }, []);

  useEffect(() => {
    if (!workflowId) return;
    getNotificationSettings(workflowId).then((data) => {
      const settings = data.settings;
      if (!settings) {
        setEnabled(true); setChannels(['email']); setEmailRecipients('');
        setSlackWebhookUrl(''); setTeamsWebhookUrl(''); setDiscordWebhookUrl('');
        setNotifyOnCompleted(true); setNotifyOnFailed(true); setMessage('');
        return;
      }
      setEnabled(settings.enabled !== false);
      setChannels(settings.channels || []);
      setEmailRecipients((settings.emailRecipients || []).join(', '));
      setSlackWebhookUrl(settings.slackWebhookUrl || '');
      setTeamsWebhookUrl(settings.teamsWebhookUrl || '');
      setDiscordWebhookUrl(settings.discordWebhookUrl || '');
      setNotifyOnCompleted(settings.notifyOnCompleted !== false);
      setNotifyOnFailed(settings.notifyOnFailed !== false);
    }).catch((err) => setError(err.message));
  }, [workflowId]);

  const toggleChannel = (channel) => {
    setChannels((current) => current.includes(channel) ? current.filter((item) => item !== channel) : [...current, channel]);
  };

  const save = async (event) => {
    event.preventDefault();
    setError(''); setMessage('');
    if (!workflowId) { setError('Select a workflow'); return; }
    try {
      await saveNotificationSettings(workflowId, {
        enabled,
        channels,
        emailRecipients: emailRecipients.split(',').map((value) => value.trim()).filter(Boolean),
        slackWebhookUrl: slackWebhookUrl.trim() || undefined,
        teamsWebhookUrl: teamsWebhookUrl.trim() || undefined,
        discordWebhookUrl: discordWebhookUrl.trim() || undefined,
        notifyOnCompleted,
        notifyOnFailed,
      });
      setMessage('Notification settings saved');
    } catch (err) { setError(err.message); }
  };

  const test = async () => {
    setError(''); setMessage('');
    try {
      const result = await testNotifications(workflowId);
      setMessage(`Test complete. Delivered: ${(result.delivered || []).join(', ') || 'none'}`);
    } catch (err) { setError(err.message); }
  };

  const sendEvent = async (event) => {
    setError(''); setMessage('');
    try {
      const result = await dispatchNotificationEvent({ workflowId, event, title: event === 'workflow.failed' ? 'Workflow failure' : 'Workflow completed', message: event === 'workflow.failed' ? 'The workflow reported a failure.' : 'The workflow completed successfully.' });
      setMessage(`Event dispatch complete. Delivered: ${(result.delivered || []).join(', ') || 'none'}`);
    } catch (err) { setError(err.message); }
  };

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <div className="card app-card"><div className="card-body">
        <h2 className="card-title">Notification Settings</h2>
        {error && <div className="alert alert-error">{error}</div>}{message && <div className="alert alert-success">{message}</div>}
        <form onSubmit={save} className="grid gap-3">
          <label className="app-field"><span className="app-label">Workflow</span><select className="select app-control" value={workflowId} onChange={(e) => setWorkflowId(e.target.value)}><option value="">Select workflow</option>{workflows.map((workflow) => <option key={workflow.id} value={workflow.id}>{workflow.name || workflow.id}</option>)}</select></label>
          <label className="flex items-center gap-2"><input type="checkbox" checked={enabled} onChange={(e) => setEnabled(e.target.checked)} /> Enabled</label>
          <div className="grid grid-cols-2 gap-2">{['email','slack','teams','discord'].map((channel) => <label key={channel} className="flex items-center gap-2"><input type="checkbox" checked={channels.includes(channel)} onChange={() => toggleChannel(channel)} /> {channel[0].toUpperCase() + channel.slice(1)}</label>)}</div>
          {channels.includes('email') && <label className="app-field"><span className="app-label">Email recipients (comma-separated)</span><input className="input app-control" value={emailRecipients} onChange={(e) => setEmailRecipients(e.target.value)} placeholder="ops@example.com, owner@example.com" /></label>}
          {channels.includes('slack') && <label className="app-field"><span className="app-label">Slack webhook URL</span><input type="url" className="input app-control" value={slackWebhookUrl} onChange={(e) => setSlackWebhookUrl(e.target.value)} /></label>}
          {channels.includes('teams') && <label className="app-field"><span className="app-label">Microsoft Teams webhook URL</span><input type="url" className="input app-control" value={teamsWebhookUrl} onChange={(e) => setTeamsWebhookUrl(e.target.value)} /></label>}
          {channels.includes('discord') && <label className="app-field"><span className="app-label">Discord webhook URL</span><input type="url" className="input app-control" value={discordWebhookUrl} onChange={(e) => setDiscordWebhookUrl(e.target.value)} /></label>}
          <label className="flex items-center gap-2"><input type="checkbox" checked={notifyOnCompleted} onChange={(e) => setNotifyOnCompleted(e.target.checked)} /> Notify on completion</label>
          <label className="flex items-center gap-2"><input type="checkbox" checked={notifyOnFailed} onChange={(e) => setNotifyOnFailed(e.target.checked)} /> Notify on failure</label>
          <button className="btn btn-primary" disabled={!workflowId}>Save Settings</button>
        </form>
      </div></div>
      <div className="card app-card"><div className="card-body"><h2 className="card-title">Test & Events</h2><p className="text-sm text-slate-400">Send a test or simulate a workflow completion/failure event for the selected workflow.</p><div className="mt-4 flex flex-wrap gap-2"><button className="btn btn-sm" disabled={!workflowId} onClick={test}>Send Test</button><button className="btn btn-sm btn-success" disabled={!workflowId} onClick={() => sendEvent('workflow.completed')}>Completion Event</button><button className="btn btn-sm btn-error" disabled={!workflowId} onClick={() => sendEvent('workflow.failed')}>Failure Event</button></div></div></div>
    </div>
  );
}
