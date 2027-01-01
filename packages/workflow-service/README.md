# Workflow Service

The TypeScript/Hono service is the backend for the n8n Automation Gateway POC. It exposes workflow, approval, AI-review, email, state, and execution-log APIs. PostgreSQL persists gateway state when configured; n8n remains responsible for workflow definitions, execution, and credential storage.

## Run locally

From the monorepo root, install dependencies and configure `packages/workflow-service/.env.development` from `.env.example`. Start local PostgreSQL and n8n, then start the service:

```bash
npm install
docker-compose up -d postgres n8n
npm run dev -w workflow-service
```

The API listens at `http://localhost:3000`. Interactive OpenAPI/Swagger documentation is at `http://localhost:3000/docs`; the OpenAPI document is `http://localhost:3000/doc`.

The root `npm run dev` command starts both the workflow service and frontend. PostgreSQL can also be started in Compose with the service container; see the [installation guide](../../docs/setup/installation.md).

## Common commands

Run these from the monorepo root:

```bash
npm run build -w workflow-service
npm test -w workflow-service
npm run setup -w workflow-service
```

`setup` requires the service and n8n to be running. It creates/reuses the standard email, webhook, and scheduled starter workflows. It does not create approval/AI integration branches; see [Workflow Setup via API](../../docs/setup/workflow-setup-api.md).

## Key routes

- `/api/v1/workflows` — create/list workflows; activation is separate and does not execute immediately.
- `/api/v1/setup/*` — provision standard email, webhook, and scheduled workflows.
- `/api/v1/approvals` — create and decide approval requests.
- `/api/v1/ai/decisions` — get an advisory AI recommendation and dispatch to n8n.
- `/api/v1/logs` — fetch up to 100 recent n8n execution summaries (n8n remains history source of truth).
- `/api/v1/monitoring/events` — stream live execution, state, health, and heartbeat SSE events.
- `/api/v1/schedules` — create, list, pause, resume, and delete interval, cron, or delayed schedules.
- `/api/v1/states` — read gateway state held in process memory.
- `/api/v1/notifications/*` — configure and dispatch Email, Slack, Teams, and Discord workflow notifications.

See the [end-to-end flow guide](../../docs/architecture/end-to-end-business-flow.md) for the UI/API/n8n sequence and known limitations.

## POC security and behavior

Set `AUTH_ENABLED=true` to require JWT or API-key credentials for `/api/v1` operations. For a fresh deployment, complete `POST /api/v1/auth/setup` or the dashboard's **Initial setup** once; public sign-up is disabled. The first account is `admin`. Admin users invite additional accounts with `POST /api/v1/auth/users/invite` and assign an explicit role. API keys can be exchanged at `/oauth/token`; the dashboard verifies bearer sessions through `/api/v1/auth/me`. Server-side RBAC protects workflows, approvals, AI, setup, logs, and state actions. Set `STORAGE_DRIVER=postgres` and `DATABASE_URL` for durable gateway records; `STORAGE_DRIVER=memory` is volatile and intended for tests or disposable runs. A workflow ID on an approval is correlation metadata; the service does not pause, resume, or automatically start the selected business workflow. n8n execution history remains in n8n. Do not expose this POC publicly or use it for sensitive decisions.
