# Issue: Phase 7 – Real-Time Monitoring

## Status

✅ **POC IMPLEMENTED** — The dashboard subscribes to `/api/v1/monitoring/events` over Server-Sent Events. The workflow service polls n8n execution summaries every three seconds while subscribers are connected and broadcasts changed execution, gateway-state, health, and heartbeat events.

## Summary

Add real-time monitoring capabilities for workflow execution and system health.

## Goals

- Support WebSockets or Server-Sent Events
- Provide live execution updates
- Stream workflow status changes to clients

## Acceptance Criteria

- Clients can receive real-time workflow events
- Execution logs update live in the UI or endpoint
- Monitoring channel remains stable during workflow execution

## Notes

This phase provides live visibility through SSE. The gateway still polls n8n for summaries, so this is browser push over an SSE channel rather than native n8n push callbacks. The manual refresh and `/api/v1/logs` fallback remain available. See [Execution Logs and State](../docs/architecture/flow-diagrams.md#execution-logs-and-state).
