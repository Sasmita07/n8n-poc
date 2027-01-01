import React, { useEffect, useState } from 'react';
import { useWorkflowApi } from '../hooks/useWorkflowApi';

export function ScheduleManager() {
  const [name, setName] = useState('');
  const [mode, setMode] = useState('interval');
  const [intervalMinutes, setIntervalMinutes] = useState(15);
  const [cronExpression, setCronExpression] = useState('0 9 * * 1-5');
  const [startsAt, setStartsAt] = useState('');
  const [schedules, setSchedules] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const { listSchedules, createSchedule, pauseSchedule, resumeSchedule, deleteSchedule } = useWorkflowApi();

  const load = async () => {
    try {
      const data = await listSchedules();
      setSchedules(Array.isArray(data.schedules) ? data.schedules : []);
    } catch (err) {
      setError(err.message);
    }
  };

  useEffect(() => { load(); }, []);

  const handleCreate = async (event) => {
    event.preventEvent?.();
    event.preventDefault();
    setLoading(true);
    setError('');
    try {
      await createSchedule({
        name: name.trim() || undefined,
        mode,
        intervalMinutes: mode === 'interval' ? Number(intervalMinutes) : undefined,
        cronExpression: mode === 'cron' ? cronExpression.trim() : undefined,
        startsAt: mode === 'delayed' ? startsAt : undefined,
      });
      setName('');
      await load();
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleAction = async (schedule, action) => {
    setError('');
    try {
      if (action === 'delete') await deleteSchedule(schedule.workflowId);
      else if (action === 'pause') await pauseSchedule(schedule.workflowId);
      else await resumeSchedule(schedule.workflowId);
      await load();
    } catch (err) {
      setError(err.message);
    }
  };

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
      <div className="card app-card">
        <div className="card-body">
          <h2 className="card-title">Create Schedule</h2>
          {error && <div className="alert alert-error">{error}</div>}
          <form onSubmit={handleCreate} className="grid gap-3">
            <label className="app-field"><span className="app-label">Name</span><input className="input app-control" value={name} onChange={(e) => setName(e.target.value)} placeholder="daily-report" /></label>
            <label className="app-field"><span className="app-label">Type</span>
              <select className="select app-control" value={mode} onChange={(e) => setMode(e.target.value)}>
                <option value="interval">Recurring interval</option>
                <option value="cron">Cron expression</option>
                <option value="delayed">Delayed start</option>
              </select>
            </label>
            {mode === 'interval' && <label className="app-field"><span className="app-label">Every (minutes)</span><input type="number" min="1" max="10080" className="input app-control" value={intervalMinutes} onChange={(e) => setIntervalMinutes(e.target.value)} /></label>}
            {mode === 'cron' && <label className="app-field"><span className="app-label">Cron expression</span><input className="input app-control font-mono" value={cronExpression} onChange={(e) => setCronExpression(e.target.value)} placeholder="0 9 * * 1-5" /><span className="text-xs text-slate-400">Minute hour day month weekday</span></label>}
            {mode === 'delayed' && <label className="app-field"><span className="app-label">Starts at</span><input type="datetime-local" className="input app-control" value={startsAt} onChange={(e) => setStartsAt(e.target.value)} required /></label>}
            <button className="btn btn-primary" disabled={loading}>{loading ? 'Creating…' : 'Create Schedule'}</button>
          </form>
        </div>
      </div>

      <div className="card app-card">
        <div className="card-body">
          <h2 className="card-title">Managed Schedules</h2>
          {schedules.length === 0 ? <p className="text-slate-400">No schedules configured.</p> : <div className="space-y-3">{schedules.map((schedule) => (
            <div key={schedule.workflowId} className="app-panel p-3">
              <div className="flex items-start justify-between gap-3">
                <div><div className="font-semibold">{schedule.name}</div><div className="text-xs text-slate-400">{schedule.mode === 'cron' ? schedule.cronExpression : schedule.mode === 'delayed' ? schedule.startsAt : `Every ${schedule.intervalMinutes} minutes`}</div><div className="text-xs mt-1">Status: {schedule.status}</div></div>
                <div className="flex gap-2">
                  {schedule.status === 'paused' ? <button className="btn btn-sm btn-success" onClick={() => handleAction(schedule, 'resume')}>Resume</button> : <button className="btn btn-sm btn-outline" onClick={() => handleAction(schedule, 'pause')}>Pause</button>}
                  <button className="btn btn-sm btn-error" onClick={() => handleAction(schedule, 'delete')}>Delete</button>
                </div>
              </div>
            </div>
          ))}</div>}
        </div>
      </div>
    </div>
  );
}
