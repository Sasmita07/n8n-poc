import { getDatabasePool, isPostgresStorage } from './database.adapter';

export interface AiDecisionEvent {
  event: 'ai.decision';
  decisionId: string;
  workflowId: string;
  recommendation: 'approve' | 'reject' | 'needs_review';
  riskLevel: 'low' | 'medium' | 'high';
  summary: string;
  rationale: string;
  humanReviewRequired: true;
  createdAt: string;
}

const aiDecisionEvents = new Map<string, AiDecisionEvent>();

export async function storeAiDecisionEvent(
  event: AiDecisionEvent,
): Promise<void> {
  if (isPostgresStorage()) {
    await getDatabasePool().query(
      `INSERT INTO ai_decision_events (decision_id, data, created_at)
       VALUES ($1, $2::jsonb, $3)
       ON CONFLICT (decision_id) DO UPDATE
       SET data = EXCLUDED.data, created_at = EXCLUDED.created_at`,
      [event.decisionId, JSON.stringify(event), event.createdAt],
    );
    return;
  }
  aiDecisionEvents.set(event.decisionId, event);
}

export async function getAiDecisionEvent(
  id: string,
): Promise<AiDecisionEvent | undefined> {
  if (isPostgresStorage()) {
    const result = await getDatabasePool().query<{ data: AiDecisionEvent }>(
      'SELECT data FROM ai_decision_events WHERE decision_id = $1',
      [id],
    );
    return result.rows[0]?.data;
  }
  return aiDecisionEvents.get(id);
}

export async function resetAiDecisionEvents(): Promise<void> {
  if (isPostgresStorage()) {
    await getDatabasePool().query('TRUNCATE ai_decision_events');
  }
  aiDecisionEvents.clear();
}
