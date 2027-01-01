# Issue: Phase 8 – Scheduling

## Status

🟡 **POC IMPLEMENTED** — The dashboard and API support recurring intervals, five-field cron expressions, delayed starts, schedule listing, pause/resume, and delete/cancel. Scheduled jobs remain n8n workflows; durable gateway scheduling and production retry/dispatch guarantees are follow-up work.

## Summary

Enable scheduled workflow execution and recurring automation.

## Goals

- Support cron expressions
- Allow delayed workflow execution
- Enable recurring workflows

## Acceptance Criteria

- Workflows can be scheduled for future execution
- Scheduled and recurring jobs are tracked reliably
- Users can view and manage schedule configurations

## Notes

Scheduling is implemented with n8n Schedule Trigger workflows: recurring intervals, five-field cron expressions, delayed starts, and dashboard/API pause, resume, list, and delete operations. Durable gateway dispatch tracking and production retry guarantees remain follow-up work.
