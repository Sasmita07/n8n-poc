import axios from 'axios';
import { sendEmailUsecase } from '../usecases/workflow/send-email/send-email.usecase';

export type NotificationChannel = 'email' | 'slack' | 'teams' | 'discord';

export interface NotificationSettings {
  workflowId: string;
  enabled: boolean;
  channels: NotificationChannel[];
  emailRecipients?: string[];
  slackWebhookUrl?: string;
  teamsWebhookUrl?: string;
  discordWebhookUrl?: string;
  notifyOnCompleted?: boolean;
  notifyOnFailed?: boolean;
}

export interface WorkflowNotificationEvent {
  workflowId: string;
  event:
    | 'workflow.completed'
    | 'workflow.failed'
    | 'workflow.started'
    | 'workflow.test';
  title?: string;
  message: string;
  timestamp?: string;
}

function formatText(event: WorkflowNotificationEvent): string {
  const title = event.title || event.event;
  return `${title}\nWorkflow: ${event.workflowId}\n${event.message}`;
}

export async function dispatchNotification(
  settings: NotificationSettings,
  event: WorkflowNotificationEvent,
): Promise<Record<string, unknown>> {
  if (!settings.enabled) return { delivered: [], skipped: ['disabled'] };

  if (
    event.event === 'workflow.completed' &&
    settings.notifyOnCompleted === false
  ) {
    return { delivered: [], skipped: ['completion notifications disabled'] };
  }
  if (event.event === 'workflow.failed' && settings.notifyOnFailed === false) {
    return { delivered: [], skipped: ['failure notifications disabled'] };
  }

  const text = formatText(event);
  const delivered: string[] = [];
  const failures: Record<string, string> = {};

  for (const channel of settings.channels) {
    try {
      if (channel === 'email') {
        if (!settings.emailRecipients?.length)
          throw new Error('No email recipients configured');
        await sendEmailUsecase({
          to: settings.emailRecipients,
          subject: event.title || `n8n workflow notification: ${event.event}`,
          body: text,
        });
      } else if (channel === 'slack' && settings.slackWebhookUrl) {
        await axios.post(
          settings.slackWebhookUrl,
          { text },
          { timeout: 10000 },
        );
      } else if (channel === 'teams' && settings.teamsWebhookUrl) {
        await axios.post(
          settings.teamsWebhookUrl,
          {
            '@type': 'MessageCard',
            '@context': 'http://schema.org/extensions',
            summary: event.title || event.event,
            themeColor: event.event === 'workflow.failed' ? 'DC2626' : '2563EB',
            title: event.title || event.event,
            text,
          },
          { timeout: 10000 },
        );
      } else if (channel === 'discord' && settings.discordWebhookUrl) {
        await axios.post(
          settings.discordWebhookUrl,
          { content: text },
          { timeout: 10000 },
        );
      } else {
        throw new Error(
          `Missing webhook or recipient configuration for ${channel}`,
        );
      }
      delivered.push(channel);
    } catch (error: any) {
      failures[channel] = error?.response?.data?.message || error.message;
    }
  }

  return { delivered, failures };
}
