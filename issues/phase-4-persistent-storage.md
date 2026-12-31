# Issue: Phase 4 – Persistent Storage

## Status

✅ **POC IMPLEMENTED** — PostgreSQL can persist gateway states, webhook operation logs, cached workflow metadata, and retryable AI decision events. The `memory` driver remains available for tests and explicitly disposable runs.

## Summary

Replace the in-memory state store with a persistent storage solution.

## Goals

- Persist gateway workflow metadata, approval/webhook state, operation logs, and AI handoff retry data in PostgreSQL
- Add a versioned schema migration that runs before the service starts accepting requests
- Keep n8n as the source of truth for workflow execution history; fetch execution summaries via n8n's API instead of duplicating its history in gateway storage
- Retain an explicit in-memory backend for unit tests and disposable development

## Acceptance Criteria

- PostgreSQL-backed states, gateway logs, workflow metadata, and AI retry payloads survive service/process reinitialization
- Schema setup is applied at startup and a configured-but-unavailable PostgreSQL service fails startup rather than silently falling back to memory
- Existing API shapes continue to work with async store operations
- PostgreSQL integration tests verify round trips and updates when a dedicated `PHASE4_TEST_DATABASE_URL` is provided
- n8n execution history remains stored by n8n and is not mirrored into the gateway database

## Notes

The service selects PostgreSQL with `STORAGE_DRIVER=postgres` and `DATABASE_URL`. Compose provides a local PostgreSQL 16 service with the `workflow_service_storage` named volume. `STORAGE_DRIVER=memory` is non-durable and logs a warning at startup. There is no automatic migration of earlier in-memory data. PostgreSQL durability does not add authentication, authorization, retention policy, or encryption policy; `/api/v1/states` still exposes stored request details in this POC. The optional round-trip integration test requires a dedicated disposable database and can be enabled with `PHASE4_TEST_DATABASE_URL=postgres://... npm run workflow-service:test`; the test truncates the gateway tables in that database. See [storage setup](../docs/setup/installation.md#environment-variables) and [Phase 4 architecture](../docs/architecture/overview.md#monitoring).
