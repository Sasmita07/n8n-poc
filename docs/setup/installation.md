# Setup & Installation Guide

This document describes how to configure, install, and run the n8n Automation Gateway POC locally, within Docker containers, or when running tests.

## Technology Stack

- **Runtime**: Node.js (v18+)
- **Package Manager**: npm workspaces
- **Workflow Service framework**: Hono / @hono/zod-openapi (TypeScript)
- **Frontend framework**: Vite (React 19 / daisyUI)
- **Containerization**: Docker & Docker Compose

---

## Environment Variables

The workflow service reads `packages/workflow-service/.env.development` when `NODE_ENV=development`, falling back to `.env`. Start from `.env.example` and keep real credentials in the ignored local file only:

```ini
# Application configuration
PORT=3000
NODE_ENV=development

# n8n instance configuration
N8N_URL=http://localhost:5678
N8N_API_KEY=your_n8n_user_api_key

# Phase 4 gateway persistence
STORAGE_DRIVER=postgres
DATABASE_URL=postgres://n8n_poc:n8n_poc_dev_only@localhost:5432/n8n_poc
N8N_APPROVAL_REQUEST_WEBHOOK_PATH=approval-request
N8N_APPROVAL_DECISION_WEBHOOK_PATH=approval-decision
N8N_AI_DECISION_WEBHOOK_PATH=ai-decision

# SMTP-backed email workflow setup
N8N_SMTP_CREDENTIAL_ID=your_n8n_smtp_credential_id
N8N_SMTP_CREDENTIAL_NAME=SMTP account
N8N_SMTP_SENDER=noreply@example.com

# Phase 3 AI provider (server-side only; never expose or commit the real key)
AI_API_URL=https://api.openai.com/v1/chat/completions
AI_API_KEY=replace_with_your_provider_key
AI_MODEL=gpt-4o-mini
```

The repository includes a ready-to-copy template at `packages/workflow-service/.env.example`. The example configures the local PostgreSQL Compose service. For disposable tests or a quick non-durable run, set `STORAGE_DRIVER=memory`; the service warns that this mode loses state on restart. When `STORAGE_DRIVER=postgres` is selected, `DATABASE_URL` is required and startup fails if PostgreSQL or schema migrations are unavailable. Webhook URLs are built from `N8N_URL` and the configured path. SMTP credentials themselves are stored in n8n; the service environment contains only the credential reference and sender address.

Create an API key in the n8n UI (Settings → n8n API) and put that same key in `N8N_API_KEY`. The Compose file does not disable Public API authentication and does not create an API key for you.

For host-run development, start PostgreSQL and n8n before the application:

```bash
docker-compose up -d postgres n8n
```

For AI-assisted triage, configure the provider key only in the workflow-service environment and activate the n8n AI decision webhook described in [Phase 3 AI Decision Integration](./workflow-setup-api.md#phase-3-ai-decision-integration).

---

## Local Installation

1. **Clone the repository**

   ```bash
   git clone <repository-url>
   cd n8n-poc
   ```

2. **Install all monorepo dependencies** (runs root npm and configures workflow-service/frontend packages)

   ```bash
   npm install
   ```

3. **Configure Environment Variables**
   Copy `packages/workflow-service/.env.example` to `packages/workflow-service/.env.development` and set local values. Do not commit the copied file or share its secrets. The Compose file overrides the database URL for the container network; when running Node directly on your host, the sample uses `localhost:5432`.

4. **Start local dependencies**

   ```bash
   docker-compose up -d postgres n8n
   ```

5. **Launch Development Servers**
   To start both the workflow-service API (port 3000) and the Vite frontend dashboard (port 5173) concurrently:
   ```bash
   npm run dev
   ```

---

## Docker Deployment

The Compose stack is a **local development POC only**. The published n8n, database, and service ports are bound to loopback for local access. The workflow service still needs a valid n8n Public API key. Do not remove the loopback restriction or use these settings for production.

Before starting Compose, create `packages/workflow-service/.env.development` from `.env.example`. The `node_app` service loads that file. n8n email-node credentials are created and stored in n8n separately; the environment variables alone do not configure the credential required by the generated Send Email node.

The project comes with container support using Docker Compose:

1. **Build and launch services** (n8n, PostgreSQL, and Node app)

   ```bash
   docker-compose build
   docker-compose up -d
   ```

   This will set up:
   - **n8n service** running at `http://localhost:5678`
   - **PostgreSQL** on loopback port `5432`, with data in the `workflow_service_storage` volume
   - **Gateway node_app** running at `http://localhost:3000`

The workflow service waits for PostgreSQL health, then applies its versioned schema migration before accepting requests. The migration creates the gateway tables; it cannot backfill records that existed only in process memory before Phase 4. The local Compose PostgreSQL credentials are development-only; change them before any non-local deployment.

2. **Stop services**
   ```bash
   docker-compose down
   ```

---

## Phase 1: Email Notifications Setup

To use email notifications via Phase 1 features, you **must**:

1. **Start n8n** (either via Docker or standalone)
2. Create an SMTP credential in n8n and set its ID/name in the workflow-service environment
3. Call `POST /api/v1/setup/email-workflow` to create or reuse and activate `send-email`

For detailed instructions, see [Email Setup Guide](./email-setup.md).

### Quick Start

```bash
# Start n8n and PostgreSQL
docker-compose up -d n8n postgres

# Start the API and frontend on the host. DATABASE_URL uses localhost:5432.
npm run dev

# Access dashboard at http://localhost:5173
# Use the Create Workflow tab's Send Email option to send a test email
```

---

## Phase 5: Authentication Setup

To enable authentication, set the following in `packages/workflow-service/.env.development`:

```ini
AUTH_ENABLED=true
JWT_SECRET=your_jwt_secret
JWT_ISSUER=your_auth_issuer
JWT_AUDIENCE=your_auth_audience
```

For a fresh deployment, remove any existing `AUTH_USERNAME`, `AUTH_PASSWORD`, `AUTH_ROLE`, `AUTH_EMAIL`, and `AUTH_USERS` settings, then restart the service. Open `http://localhost:5173` and complete the **Initial setup** once to create the first `admin` account. Public sign-up is disabled; the admin can invite users from the dashboard **Users** tab and assign explicit roles.

---

## Verification Checklist

- ✅ Node.js v18+ installed
- ✅ npm and Docker installed
- ✅ All dependencies installed (`npm install`)
- ✅ `.env` file configured
- ✅ PostgreSQL configured when `STORAGE_DRIVER=postgres` (or memory mode intentionally selected for disposable testing)
- ✅ n8n running on port 5678
- ✅ Workflow service running on port 3000
- ✅ Frontend accessible on port 5173
- ✅ API Swagger docs at `http://localhost:3000/docs`

For more details on specific features, refer to the [Architecture documentation](../architecture/overview.md).
