import { OpenAPIHono } from '@hono/zod-openapi';
import { swaggerUI } from '@hono/swagger-ui';
import { loggerMiddleware } from './middlewares/logger.middleware';
import { corsMiddleware } from './middlewares/cors.middleware';
import { errorHandlerMiddleware } from './middlewares/error-handler.middleware';
import { appConfig } from './config/app.config';
import { workflowRouter } from './routers/workflow/workflow.router';
import { webhookRouter } from './routers/webhook/webhook.router';
import { statesRouter } from './routers/states/states.router';
import { logsRouter } from './routers/logs/logs.router';
import { healthRouter } from './routers/health/health.router';
import { emailRouter } from './routers/email/email.router';
import { setupRouter } from './routers/setup/setup.router';
import { approvalsRouter } from './routers/approvals/approvals.router';
import { aiRouter } from './routers/ai/ai.router';
import { authRouter } from './routers/auth/auth.router';
import { monitoringRouter } from './routers/monitoring/monitoring.router';
import { schedulesRouter } from './routers/schedules/schedules.router';
import { authMiddleware, rbacMiddleware } from './middlewares/auth.middleware';
import { notificationsRouter } from './routers/notifications/notifications.router';

export const app = new OpenAPIHono();

// Global Middlewares
app.use('*', corsMiddleware);
app.use('*', loggerMiddleware);
app.use('/api/v1/*', authMiddleware);
app.use('/api/v1/*', rbacMiddleware);

// Root Service Info Route
app.get('/', (c) => {
  return c.json({
    service: appConfig.name,
    version: appConfig.version,
    status: 'running',
    timestamp: new Date().toISOString(),
    docs: '/docs',
  });
});

// Domain Routers
app.route('/', workflowRouter);
app.route('/', webhookRouter);
app.route('/', statesRouter);
app.route('/', logsRouter);
app.route('/', healthRouter);
app.route('/', emailRouter);
app.route('/', approvalsRouter);
app.route('/', aiRouter);
app.route('/', setupRouter);
app.route('/', authRouter);
app.route('/', monitoringRouter);
app.route('/', schedulesRouter);
app.route('/', notificationsRouter);

// OpenAPI Spec Endpoint
app.doc('/doc', {
  openapi: '3.0.0',
  info: {
    title: 'n8n Workflow Service API',
    version: appConfig.version,
    description: 'RESTful Automation Gateway Service Documentation',
  },
});

// Traditional Swagger UI
app.get('/docs', swaggerUI({ url: '/doc' }));
app.get('/swagger', swaggerUI({ url: '/doc' }));

// Global Error Handler
app.onError(errorHandlerMiddleware);
