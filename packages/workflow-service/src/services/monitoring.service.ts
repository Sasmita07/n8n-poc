type SseController = ReadableStreamDefaultController<Uint8Array>;

const subscribers = new Set<SseController>();
const encoder = new TextEncoder();
let pollTimer: ReturnType<typeof setInterval> | undefined;
let heartbeatTimer: ReturnType<typeof setInterval> | undefined;
let pollingMonitor: (() => Promise<void>) | undefined;

function formatEvent(event: string, data: unknown): Uint8Array {
  return encoder.encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
}

export function publishMonitoringEvent(event: string, data: unknown): void {
  const payload = formatEvent(event, data);
  for (const controller of subscribers) {
    try {
      controller.enqueue(payload);
    } catch {
      subscribers.delete(controller);
    }
  }
}

export function subscribeMonitoring(controller: SseController): () => void {
  subscribers.add(controller);

  if (!pollTimer) {
    pollTimer = setInterval(() => {
      void pollingMonitor?.();
    }, 3000);
  }

  if (!heartbeatTimer) {
    heartbeatTimer = setInterval(() => {
      publishMonitoringEvent('heartbeat', {
        timestamp: new Date().toISOString(),
      });
    }, 15000);
  }

  return () => {
    subscribers.delete(controller);
    if (subscribers.size === 0) {
      if (pollTimer) clearInterval(pollTimer);
      if (heartbeatTimer) clearInterval(heartbeatTimer);
      pollTimer = undefined;
      heartbeatTimer = undefined;
    }
  };
}

export function setMonitoringPoller(poller: () => Promise<void>): void {
  pollingMonitor = poller;
}
