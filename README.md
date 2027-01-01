# n8n Automation Gateway (Monorepo POC)

This project is a **local Proof of Concept (POC)** demonstrating how a React dashboard and a **Node.js/Hono** service (`workflow-service`) integrate with **n8n** for workflow creation, approval events, email notifications, AI-assisted triage, and execution monitoring.

It is structured as an npm workspaces monorepo containing a Gateway workflow service and a visual control dashboard.

---

## Workspace Structure

- **[packages/workflow-service](./packages/workflow-service)**: Hono TypeScript API service handling REST routing, n8n/provider calls, and PostgreSQL-backed gateway state.
- **[packages/frontend](./packages/frontend)**: Vite dashboard for workflows, execution logs, and human approval requests.

---

## Detailed Documentation

Documentation is organized by context under the `docs/` folder:

- ⚙️ **[Setup & Installation Guide](./docs/setup/installation.md)**: Steps to install dependencies, manage environment variables, and spin up Docker containers.
- 📐 **[System Architecture & Flow Diagrams](./docs/architecture/flow-diagrams.md)**: Visual mappings of gateway orchestration flows and execution lifecycles.
- 🔁 **[End-to-End Business Flow](./docs/architecture/end-to-end-business-flow.md)**: Setup requirements, a purchase-approval scenario, expected events, verification steps, and POC limits.
- 🔌 **[API Endpoints Reference](./docs/api/endpoints.md)**: Complete list of HTTP methods, routes, parameters, and payloads.
- 🗺️ **[Roadmap & Future Vision](./docs/roadmap/future.md)**: Completed Phase 2 approval and Phase 3 AI-assisted workflow POCs, plus future production-readiness work.

---

## Quick Start

### 1. Install Workspace Dependencies

Execute npm install at the monorepo root to configure workspaces:

```bash
npm install
```

### 2. Start n8n and PostgreSQL

Start the local n8n and PostgreSQL dependencies. The included Compose setup is for local development only and binds ports to loopback; a valid n8n Public API key is still required. See [Setup & Installation](./docs/setup/installation.md).

### 3. Configure Environment

Copy `packages/workflow-service/.env.example` to `packages/workflow-service/.env.development` and configure n8n access, PostgreSQL, an SMTP credential reference, and (if using AI) an OpenAI-compatible provider. The local Compose stack provides PostgreSQL and stores data in a named volume. Keep the local env file private and uncommitted.

For host-run development, start the local dependencies before the app: `docker-compose up -d postgres n8n`.

### 4. Run Development Server

To launch both the workflow-service and the Vite frontend dashboard concurrently:

```bash
npm run dev
```

The service applies its schema migration before listening. For containerized development, `docker-compose up` starts PostgreSQL, n8n, and the service together.

- **Workflow Service**: `http://localhost:3000`
- **Swagger Documentation**: `http://localhost:3000/docs`
- **Dashboard Interface**: `http://localhost:5173`

The dashboard's setup actions create standard starter workflows. Before testing approvals, create/activate the `approval-request`, `approval-decision`, and `send-email` integration workflows; for AI Review, also configure an AI provider and activate `ai-decision`. See [Workflow Setup via API](./docs/setup/workflow-setup-api.md).

**Approval semantics:** a linked approval stores the selected workflow ID as a reference. It does not pause, resume, or start that business workflow. Approval and decision each start separate n8n executions, and the `approval-decision` workflow must be configured to perform downstream actions. Gateway records are PostgreSQL-backed with the sample configuration; n8n remains the source of truth for execution history. Phase 5 authentication is optional via `AUTH_ENABLED=true`. When enabled, the dashboard exchanges API credentials or presents a bearer JWT, and approval requester/decision identity is verified by the API. RBAC is enforced server-side. Use test identities only and do not expose this POC publicly.

**Authentication:** with `AUTH_ENABLED=true`, open the dashboard and complete **Initial setup** to create the first `admin` account. Public sign-up is disabled; the admin invites users from the **Users** tab and assigns `admin`, `operator`, `approver`, or `viewer`. JWT sessions and server-side RBAC protect API operations.

**Real-time monitoring:** the Execution Logs view uses `GET /api/v1/monitoring/events` to receive Server-Sent Events for execution, gateway-state, health, and heartbeat updates. The workflow service polls n8n summaries every three seconds while subscribers are connected and pushes changes to the dashboard. Manual refresh remains available.

**Scheduling:** the dashboard and API support recurring interval, cron, and delayed-start schedules, plus pause, resume, and delete operations. These schedules are implemented as active n8n workflows.

**Notifications:** the dashboard and API support per-workflow Email, Slack, Microsoft Teams, and Discord settings, plus test, completion, and failure events. Delivery is synchronous and failures are reported per channel; durable retry queues are not included.
