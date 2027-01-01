import { OpenAPIHono, z } from '@hono/zod-openapi';
import { listExecutionsUsecase } from '../../usecases/workflow/list-executions/list-executions.usecase';
import { getStatesUsecase } from '../../usecases/states/get-states/get-states.usecase';
import {
  publishMonitoringEvent,
  setMonitoringPoller,
  subscribeMonitoring,
} from '../../services/monitoring.service';

export const monitoringRouter = new OpenAPIHono();

let lastExecutions = '';
let lastStates = '';

setMonitoringPoller(async () => {
  try {
    const [executions, states] = await Promise.all([
      listExecutionsUsecase(),
      getStatesUsecase(),
    ]);

    const executionSnapshot = JSON.stringify(executions.logs);
    if (executionSnapshot !== lastExecutions) {
      lastExecutions = executionSnapshot;
      publishMonitoringEvent('executions', executions);
    }

    const stateSnapshot = JSON.stringify(states.states);
    if (stateSnapshot !== lastStates) {
      lastStates = stateSnapshot;
      publishMonitoringEvent('states', states);
    }

    publishMonitoringEvent('health', {
      status: 'healthy',
      timestamp: new Date().toISOString(),
      uptime: process.uptime(),
    });
  } catch (error: any) {
    publishMonitoringEvent('health', {
      status: 'degraded',
      timestamp: new Date().toISOString(),
      uptime: process.uptime(),
      error: error.message,
    });
  }
});

const monitoringEventsRoute = {
  method: 'get' as const,
  path: '/api/v1/monitoring/events',
  tags: ['Monitoring'],
  summary: 'Stream live workflow and system monitoring events',
  description:
    'Server-Sent Events stream for execution changes, gateway state changes, system health, and heartbeats.',
  responses: {
    200: {
      content: {
        'text/event-stream': {
          schema: z.string().openapi({
            description:
              'SSE events such as connected, executions, states, health, and heartbeat.',
          }),
        },
      },
      description: 'Continuous server-sent event stream',
    },
  },
};

monitoringRouter.openapi(monitoringEventsRoute, (c) => {
  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      const unsubscribe = subscribeMonitoring(controller);
      const encoder = new TextEncoder();

      controller.enqueue(
        encoder.encode(
          `event: connected\ndata: ${JSON.stringify({ timestamp: new Date().toISOString() })}\n\n`,
        ),
      );

      void (async () => {
        try {
          const [executions, states] = await Promise.all([
            listExecutionsUsecase(),
            getStatesUsecase(),
          ]);
          controller.enqueue(
            encoder.encode(
              `event: executions\ndata: ${JSON.stringify(executions)}\n\n`,
            ),
          );
          controller.enqueue(
            encoder.encode(
              `event: states\ndata: ${JSON.stringify(states)}\n\n`,
            ),
          );
          publishMonitoringEvent('health', {
            status: 'healthy',
            timestamp: new Date().toISOString(),
            uptime: process.uptime(),
          });
        } catch (error: any) {
          controller.enqueue(
            encoder.encode(
              `event: health\ndata: ${JSON.stringify({ status: 'degraded', timestamp: new Date().toISOString(), uptime: process.uptime(), error: error.message })}\n\n`,
            ),
          );
        }
      })();

      (c as any).req.raw.signal?.addEventListener('abort', () => {
        unsubscribe();
        try {
          controller.close();
        } catch {}
      });
    },
  });

  return new Response(stream, {
    status: 200,
    headers: {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
      'X-Accel-Buffering': 'no',
    },
  });
});
