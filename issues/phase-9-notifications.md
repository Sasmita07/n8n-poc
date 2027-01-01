# Issue: Phase 9 – Notifications

## Status

🟡 **POC IMPLEMENTED** — Email, Slack, Microsoft Teams, and Discord notification channels are supported through per-workflow settings. Completion/failure/test event dispatch is available through the API and dashboard; durable delivery queues and provider-specific retry policies remain follow-up work.

## Summary

Integrate notification channels for workflow events and alerts.

## Goals

- Add Slack integration
- Add Microsoft Teams integration
- Add Discord integration
- Add email notification support

## Acceptance Criteria

- Workflow events can be sent to external messaging platforms
- Notification settings can be configured per workflow
- Alerts are delivered on workflow completion or failure

## Notes

Notifications support email and webhook channels, per-workflow configuration, test dispatch, and completion/failure event policies. Delivery does not use a durable queue; failed channel deliveries are reported in the response and can be retried manually.

Notifications help stakeholders stay informed about automation outcomes. Approval email setup and credential requirements are documented in the [Email Setup Guide](../docs/setup/email-setup.md).
