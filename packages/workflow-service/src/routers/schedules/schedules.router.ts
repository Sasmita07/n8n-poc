import { OpenAPIHono, createRoute, z } from '@hono/zod-openapi';
import { createScheduledWorkflow } from '../../usecases/workflow/setup/setup-workflows.usecase';
import {
  deactivateN8nWorkflow,
  deleteN8nWorkflow,
  activateN8nWorkflow,
} from '../../gateways/external/n8n-client.adapter';
import {
  getAllStates,
  setState,
} from '../../gateways/db/automation-store.adapter';

export const schedulesRouter = new OpenAPIHono();

function validateCron(expression: string) {
  if (!expression || expression.trim().split(/\s+/).length !== 5) {
    throw new Error('cronExpression must contain exactly 5 fields');
  }
}

const scheduleSchema = z.object({
  id: z.string(),
  name: z.string(),
  workflowId: z.string(),
  mode: z.enum(['interval', 'cron', 'delayed']),
  status: z.enum(['active', 'paused', 'cancelled']),
  intervalMinutes: z.number().optional(),
  cronExpression: z.string().optional(),
  startsAt: z.string().optional(),
  createdAt: z.string(),
  updatedAt: z.any().optional(),
});

const createScheduleRoute = createRoute({
  method: 'post',
  path: '/api/v1/schedules',
  tags: ['Schedules'],
  summary: 'Create and track a scheduled workflow',
  request: {
    body: {
      content: {
        'application/json': {
          schema: z.object({
            name: z.string().optional(),
            mode: z.enum(['interval', 'cron', 'delayed']).default('interval'),
            intervalMinutes: z.number().min(1).max(10080).optional(),
            cronExpression: z.string().optional(),
            startsAt: z.string().optional(),
          }),
        },
      },
    },
  },
  responses: {
    200: {
      content: {
        'application/json': {
          schema: z.object({ success: z.boolean(), schedule: scheduleSchema }),
        },
      },
      description: 'Schedule created',
    },
    400: {
      content: {
        'application/json': {
          schema: z.object({ success: z.boolean(), error: z.string() }),
        },
      },
      description: 'Invalid schedule',
    },
  },
});

schedulesRouter.openapi(createScheduleRoute, async (c) => {
  try {
    const body = c.req.valid('json');
    if (body.mode === 'cron') validateCron(body.cronExpression || '');
    if (
      body.mode === 'delayed' &&
      (!body.startsAt || Number.isNaN(new Date(body.startsAt).getTime()))
    ) {
      return c.json(
        { success: false, error: 'startsAt must be a valid ISO date-time' },
        400,
      );
    }

    const name = body.name?.trim() || 'scheduled-workflow';
    const created = await createScheduledWorkflow(
      name,
      body.intervalMinutes,
      body.mode,
      body.cronExpression,
      body.startsAt,
    );
    const now = new Date().toISOString();
    const schedule = {
      id: created.workflowId,
      name,
      workflowId: created.workflowId,
      mode: body.mode,
      status: 'active' as const,
      intervalMinutes:
        body.mode === 'interval' ? body.intervalMinutes || 15 : undefined,
      cronExpression: body.mode === 'cron' ? body.cronExpression : undefined,
      startsAt: body.mode === 'delayed' ? body.startsAt : undefined,
      createdAt: now,
      updatedAt: now,
    };
    await setState(`schedule:${created.workflowId}`, schedule);
    return c.json({ success: true, schedule }, 200);
  } catch (error: any) {
    return c.json({ success: false, error: error.message }, 400);
  }
});

const listSchedulesRoute = createRoute({
  method: 'get',
  path: '/api/v1/schedules',
  tags: ['Schedules'],
  summary: 'List tracked schedules',
  responses: {
    200: {
      content: {
        'application/json': {
          schema: z.object({
            success: z.boolean(),
            schedules: z.array(scheduleSchema),
          }),
        },
      },
      description: 'Schedules retrieved',
    },
  },
});

schedulesRouter.openapi(listSchedulesRoute, async (c) => {
  const states = await getAllStates();
  const schedules = Object.entries(states)
    .filter(([key]) => key.startsWith('schedule:'))
    .map(([, state]) => state as any)
    .filter((schedule) => schedule.status !== 'cancelled')
    .sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
  return c.json({ success: true, schedules }, 200);
});

const scheduleActionRoute = createRoute({
  method: 'post',
  path: '/api/v1/schedules/{workflowId}/{action}',
  tags: ['Schedules'],
  summary: 'Pause or resume a schedule',
  request: {
    params: z.object({
      workflowId: z.string(),
      action: z.enum(['pause', 'resume']),
    }),
  },
  responses: {
    200: {
      content: {
        'application/json': {
          schema: z.object({ success: z.boolean(), schedule: scheduleSchema }),
        },
      },
      description: 'Schedule updated',
    },
    404: {
      content: {
        'application/json': {
          schema: z.object({ success: z.boolean(), error: z.string() }),
        },
      },
      description: 'Schedule not found',
    },
  },
});

schedulesRouter.openapi(scheduleActionRoute, async (c) => {
  const { workflowId, action } = c.req.valid('param');
  const states = await getAllStates();
  const schedule = states[`schedule:${workflowId}`] as any;
  if (!schedule || schedule.status === 'cancelled')
    return c.json({ success: false, error: 'Schedule not found' }, 404);

  const result =
    action === 'pause'
      ? await deactivateN8nWorkflow(workflowId)
      : await activateN8nWorkflow(workflowId, {});
  const updatedSchedule = {
    ...schedule,
    status: action === 'pause' ? ('paused' as const) : ('active' as const),
    updatedAt: new Date().toISOString(),
    n8n: result,
  };
  await setState(`schedule:${workflowId}`, updatedSchedule);
  return c.json({ success: true, schedule: updatedSchedule }, 200);
});

const deleteScheduleRoute = createRoute({
  method: 'delete',
  path: '/api/v1/schedules/{workflowId}',
  tags: ['Schedules'],
  summary: 'Cancel and delete a scheduled workflow',
  request: { params: z.object({ workflowId: z.string() }) },
  responses: {
    200: {
      content: {
        'application/json': {
          schema: z.object({ success: z.boolean(), workflowId: z.string() }),
        },
      },
      description: 'Schedule deleted',
    },
  },
});

schedulesRouter.openapi(deleteScheduleRoute, async (c) => {
  const { workflowId } = c.req.valid('param');
  await deleteN8nWorkflow(workflowId);
  await setState(`schedule:${workflowId}`, {
    status: 'cancelled',
    updatedAt: new Date().toISOString(),
  });
  return c.json({ success: true, workflowId }, 200);
});
