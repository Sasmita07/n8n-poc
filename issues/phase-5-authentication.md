# Issue: Phase 5 – Authentication

## Summary

Add authentication and access control for the automation API.

## Goals

- Implement JWT authentication
- Support API key authentication
- Add OAuth support for external clients
- Enable role-based access control (RBAC)

## Acceptance Criteria

- API endpoints require authentication where appropriate
- API keys can be issued and validated
- RBAC policies are enforced for workflows and actions

## Notes

This phase secures the automation platform and prepares it for multi-user usage.

## Implementation

- Authentication is enforced by the backend, not by hiding dashboard controls.
- The UI checks `GET /api/v1/auth/status`, then presents credential entry only when authentication is enabled.
- API keys are exchanged through `/oauth/token` for short-lived bearer JWT sessions.
- Pasted bearer tokens are verified through `GET /api/v1/auth/me` before use.
- The UI stores only the bearer session; it does not persist API keys.
- JWT/API-key identity is used to bind approval requester and decision actors.
- RBAC remains authoritative in backend middleware for workflows, approvals, AI, setup, and logs.

## Configuration

```env
AUTH_ENABLED=true
JWT_SECRET=replace_with_a_long_random_secret
JWT_ISSUER=n8n-workflow-service
JWT_AUDIENCE=n8n-workflow-client
API_KEY=replace_with_a_service_api_key
API_KEY_ROLE=operator
```

## Status

**✅ POC IMPLEMENTED** — JWT, API-key authentication, username/password login, first-admin setup, admin invitations, verified identity, and RBAC are complete.

## Authentication flow

1. A fresh deployment completes **Initial setup** once and creates the first `admin` account.
2. The initial setup response creates an authenticated JWT session.
3. Public sign-up is disabled.
4. An admin uses the **Users** tab to invite users and assign `admin`, `operator`, `approver`, or `viewer` roles.
5. Invited users sign in with username/password and receive a short-lived bearer JWT.
6. Protected API routes and role controls are enforced by server-side middleware.

## RBAC

- `admin`: full workflow, approval, AI, setup, logs, and user management access
- `operator`: workflow, setup, AI, approval, and logs access
- `approver`: view logs and create/decide approvals
- `viewer`: read logs and view approvals only
