# Issue: Phase 10 – Docker Deployment

## Status

🟡 **LOCAL DEVELOPMENT ONLY** — Compose scaffolding starts n8n, PostgreSQL, and the workflow service. Published ports are loopback-only, but the stack still uses development credentials and lacks production hardening. It is not a staging or production deployment.

## Summary

Containerize the application stack for reproducible deployment.

## Goals

- Containerize Node.js application
- Containerize n8n service
- Containerize PostgreSQL and Redis if used
- Use Docker Compose for orchestration

## Acceptance Criteria

- The full stack can run in Docker Compose
- Services start reliably in development and staging environments
- Configuration is documented for container deployment

## Notes

Containerization simplifies local environment setup. Do not expose the current Compose stack publicly; see the security warning in [Setup & Installation](../docs/setup/installation.md#docker-deployment).
