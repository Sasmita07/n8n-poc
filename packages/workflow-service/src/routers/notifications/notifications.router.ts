import { OpenAPIHono, createRoute, z } from '@hono/zod-openapi';
import { getState, setState } from '../../gateways/db/automation-store.adapter';
import {
  dispatchNotification,
  type NotificationSettings,
} from '../../services/notification.service';

export const notificationsRouter = new OpenAPIHono();

const channelSchema = z.enum(['email', 'slack', 'teams', 'discord']);
const settingsSchema = z.object({
  workflowId: z.string(),
  enabled: z.boolean(),
  channels: z.array(channelSchema),
  emailRecipients: z.array(z.string().email()).optional(),
  slackWebhookUrl: z.string().url().optional(),
  teamsWebhookUrl: z.string().url().optional(),
  discordWebhookUrl: z.string().url().optional(),
  notifyOnCompleted: z.boolean().optional(),
  notifyOnFailed: z.boolean().optional(),
});

const configRoute = createRoute({
  method: 'put',
  path: '/api/v1/notifications/settings/{workflowId}',
  tags: ['Notifications'],
  summary: 'Configure workflow notification channels',
  request: {
    params: z.object({ workflowId: z.string() }),
    body: {
      content: {
        'application/json': {
          schema: settingsSchema.omit({ workflowId: true }),
        },
      },
    },
  },
  responses: {
    200: {
      content: {
        'application/json': {
          schema: z.object({ success: z.boolean(), settings: settingsSchema }),
        },
      },
      description: 'Settings saved',
    },
  },
});

notificationsRouter.openapi(configRoute, async (c) => {
  const { workflowId } = c.req.valid('param');
  const body = c.req.valid('json');
  const settings: NotificationSettings = {
    ...body,
    workflowId,
    enabled: body.enabled ?? true,
    channels: body.channels ?? [],
  };
  await setState(`notification:workflow:${workflowId}`, settings);
  return c.json({ success: true, settings }, 200);
});

const getConfigRoute = createRoute({
  method: 'get',
  path: '/api/v1/notifications/settings/{workflowId}',
  tags: ['Notifications'],
  summary: 'Get workflow notification settings',
  request: { params: z.object({ workflowId: z.string() }) },
  responses: {
    200: {
      content: {
        'application/json': {
          schema: z.object({
            success: z.boolean(),
            settings: settingsSchema.nullable(),
          }),
        },
      },
      description: 'Settings retrieved',
    },
  },
});

notificationsRouter.openapi(getConfigRoute, async (c) => {
  const { workflowId } = c.req.valid('param');
  const settings = await getState(`notification:workflow:${workflowId}`);
  return c.json(
    {
      success: true,
      settings:
        settings.status === 'not_found'
          ? null
          : (settings as unknown as NotificationSettings),
    },
    200,
  );
});

const eventRoute = createRoute({
  method: 'post',
  path: '/api/v1/notifications/events',
  tags: ['Notifications'],
  summary: 'Dispatch a workflow completion or failure notification',
  request: {
    body: {
      content: {
        'application/json': {
          schema: z.object({
            workflowId: z.string(),
            event: z.enum([
              'workflow.completed',
              'workflow.failed',
              'workflow.started',
              'workflow.test',
            ]),
            title: z.string().optional(),
            message: z.string(),
          }),
        },
      },
    },
  },
  responses: {
    200: {
      content: {
        'application/json': {
          schema: z.object({
            success: z.boolean(),
            delivered: z.array(z.string()).optional(),
            failures: z.record(z.string(), z.string()).optional(),
            skipped: z.array(z.string()).optional(),
          }),
        },
      },
      description: 'Notification dispatch result',
    },
  },
});

notificationsRouter.openapi(eventRoute, async (c) => {
  const event = c.req.valid('json');
  const state = await getState(`notification:workflow:${event.workflowId}`);
  if (state.status === 'not_found') {
    return c.json(
      {
        success: true,
        delivered: [],
        skipped: ['No notification settings configured'],
      },
      200,
    );
  }

  const settings = state as unknown as NotificationSettings;
  const result = await dispatchNotification(settings, {
    ...event,
    timestamp: new Date().toISOString(),
  });
  await setState(`notification:last:${event.workflowId}`, {
    workflowId: event.workflowId,
    event: event.event,
    timestamp: new Date().toISOString(),
    result,
  } as any);
  return c.json({ success: true, ...result }, 200);
});

const testRoute = createRoute({
  method: 'post',
  path: '/api/v1/notifications/settings/{workflowId}/test',
  tags: ['Notifications'],
  summary: 'Send a test notification to configured channels',
  request: { params: z.object({ workflowId: z.string() }) },
  responses: {
    200: {
      content: {
        'application/json': {
          schema: z.object({
            success: z.boolean(),
            delivered: z.array(z.string()).optional(),
            failures: z.record(z.string(), z.string()).optional(),
            skipped: z.array(z.string()).optional(),
          }),
        },
      },
      description: 'Test dispatch result',
    },
  },
});

notificationsRouter.openapi(testRoute, async (c) => {
  const { workflowId } = c.req.valid('param');
  const state = await getState(`notification:workflow:${workflowId}`);
  if (state.status === 'not_found') {
    return c.json(
      {
        success: true,
        delivered: [],
        skipped: ['No notification settings configured'],
      },
      200,
    );
  }
  const result = await dispatchNotification(
    state as unknown as NotificationSettings,
    {
      workflowId,
      event: 'workflow.test',
      title: 'n8n POC notification test',
      message: 'This is a test notification from the n8n Automation Gateway.',
    },
  );
  return c.json({ success: true, ...result }, 200);
});
