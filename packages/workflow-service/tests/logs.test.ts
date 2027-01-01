import { describe, it, expect, beforeEach, vi } from 'vitest';
import axios from 'axios';
import { app } from '../src/app';
import { resetState } from '../src/gateways/db/automation-store.adapter';

vi.mock('axios');

describe('Logs Domain Routes (/api/v1/logs)', () => {
  beforeEach(async () => {
    vi.clearAllMocks();
    await resetState();
  });

  it('GET /api/v1/logs - returns n8n execution history', async () => {
    vi.mocked(axios.get).mockResolvedValueOnce({
      data: {
        data: [
          {
            id: 'execution-1',
            workflowId: 'workflow-1',
            status: 'success',
            startedAt: '2026-11-22T12:00:00.000Z',
          },
        ],
        nextCursor: 'cursor-2',
      },
    });

    const res = await app.request('/api/v1/logs');
    expect(res.status).toBe(200);

    const data = await res.json();
    expect(data.success).toBe(true);
    expect(data.logs).toHaveLength(1);
    expect(data.logs[0].id).toBe('execution-1');
    expect(data.nextCursor).toBe('cursor-2');
    expect(axios.get).toHaveBeenCalledWith(
      expect.stringContaining('/api/v1/executions'),
      expect.objectContaining({
        params: { limit: 100, includeData: false },
      }),
    );
  });

  it('GET /doc - includes the monitoring SSE endpoint', async () => {
    const res = await app.request('/doc');
    expect(res.status).toBe(200);

    const data = await res.json();
    expect(data.paths['/api/v1/monitoring/events']).toBeDefined();
    expect(data.paths['/api/v1/monitoring/events'].get.tags).toContain(
      'Monitoring',
    );
  });

  it('GET /api/v1/monitoring/events - returns a server-sent event stream', async () => {
    vi.mocked(axios.get).mockResolvedValueOnce({
      data: { data: [], nextCursor: null },
    });

    const res = await app.request('/api/v1/monitoring/events');
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toContain('text/event-stream');
    expect(res.headers.get('cache-control')).toContain('no-cache');
  });
});
