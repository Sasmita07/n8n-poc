import { beforeEach, describe, expect, it, vi } from 'vitest';
import axios from 'axios';
import { app } from '../src/app';
import { resetState } from '../src/gateways/db/automation-store.adapter';

vi.mock('axios');

describe('Notification settings and event routes', () => {
  beforeEach(async () => {
    vi.clearAllMocks();
    await resetState();
  });

  it('saves and retrieves per-workflow notification settings', async () => {
    const put = await app.request('/api/v1/notifications/settings/wf-1', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        enabled: true,
        channels: ['email', 'slack'],
        emailRecipients: ['ops@example.com'],
        slackWebhookUrl: 'https://hooks.slack.example/test',
        notifyOnCompleted: true,
        notifyOnFailed: true,
      }),
    });

    expect(put.status).toBe(200);

    const get = await app.request('/api/v1/notifications/settings/wf-1');
    expect(get.status).toBe(200);
    const data = await get.json();
    expect(data.settings.workflowId).toBe('wf-1');
    expect(data.settings.channels).toEqual(['email', 'slack']);
  });

  it('dispatches completion events only when enabled', async () => {
    vi.mocked(axios.post).mockResolvedValue({ data: { ok: true } });

    await app.request('/api/v1/notifications/settings/wf-2', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        enabled: true,
        channels: ['slack'],
        slackWebhookUrl: 'https://hooks.slack.example/test',
        notifyOnCompleted: true,
        notifyOnFailed: false,
      }),
    });

    const completed = await app.request('/api/v1/notifications/events', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        workflowId: 'wf-2',
        event: 'workflow.completed',
        message: 'Completed successfully',
      }),
    });

    expect(completed.status).toBe(200);
    const data = await completed.json();
    expect(data.delivered).toContain('slack');
  });

  it('skips failure notifications when explicitly disabled', async () => {
    await app.request('/api/v1/notifications/settings/wf-3', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        enabled: true,
        channels: ['discord'],
        discordWebhookUrl: 'https://discord.example/api/webhooks/test',
        notifyOnFailed: false,
      }),
    });

    const response = await app.request('/api/v1/notifications/events', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        workflowId: 'wf-3',
        event: 'workflow.failed',
        message: 'Failed',
      }),
    });

    expect(response.status).toBe(200);
    const data = await response.json();
    expect(data.delivered).toEqual([]);
    expect(data.skipped).toContain('failure notifications disabled');
  });
});
