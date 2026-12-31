import type { LogModel } from '../../types/models/log.model';
import type { StateModel } from '../../types/models/state.model';
import type { WorkflowModel } from '../../types/models/workflow.model';
import { getDatabasePool, isPostgresStorage } from './database.adapter';
import { resetAiDecisionEvents } from './ai-decision-store.adapter';

const automationLogs: LogModel[] = [];
const trackedStates: Record<string, StateModel> = {};
const workflows: Record<string, WorkflowModel> = {};

export async function resetState(): Promise<void> {
  if (isPostgresStorage()) {
    await getDatabasePool().query(
      'TRUNCATE gateway_states, gateway_logs, gateway_workflows RESTART IDENTITY',
    );
  }
  automationLogs.length = 0;
  Object.keys(trackedStates).forEach((key) => delete trackedStates[key]);
  Object.keys(workflows).forEach((key) => delete workflows[key]);
  await resetAiDecisionEvents();
}

export async function addLog(
  payload: any,
  source = 'unknown',
): Promise<LogModel> {
  if (isPostgresStorage()) {
    const result = await getDatabasePool().query<{
      id: string;
      source: string;
      payload: any;
      status: string;
      created_at: Date;
    }>(
      `INSERT INTO gateway_logs (source, payload, status)
       VALUES ($1, $2::jsonb, 'received')
       RETURNING id, source, payload, status, created_at`,
      [source, payload === undefined ? null : JSON.stringify(payload)],
    );
    const row = result.rows[0];
    return {
      id: Number(row.id),
      source: row.source,
      payload: row.payload,
      status: row.status,
      createdAt: new Date(row.created_at),
    };
  }

  const log: LogModel = {
    id: automationLogs.length + 1,
    source,
    payload,
    status: 'received',
    createdAt: new Date(),
  };

  automationLogs.push(log);
  return log;
}

export async function updateLog(
  logId: number,
  updates: Partial<LogModel> = {},
): Promise<LogModel | null> {
  if (isPostgresStorage()) {
    const { id: _id, ...fields } = updates;
    const hasStatus = Object.prototype.hasOwnProperty.call(fields, 'status');
    const hasError = Object.prototype.hasOwnProperty.call(fields, 'error');
    const result = await getDatabasePool().query<{
      id: string;
      source: string;
      payload: any;
      status: string;
      created_at: Date;
      updated_at: Date;
      error?: string;
    }>(
      `UPDATE gateway_logs
         SET status = CASE WHEN $2 THEN $3 ELSE status END,
           error = CASE WHEN $4 THEN $5 ELSE error END,
           updated_at = NOW()
       WHERE id = $1
       RETURNING id, source, payload, status, created_at, updated_at, error`,
      [logId, hasStatus, fields.status ?? null, hasError, fields.error ?? null],
    );
    const row = result.rows[0];
    return row
      ? {
          id: Number(row.id),
          source: row.source,
          payload: row.payload,
          status: row.status,
          createdAt: new Date(row.created_at),
          updatedAt: row.updated_at ? new Date(row.updated_at) : undefined,
          error: row.error,
        }
      : null;
  }

  const log = automationLogs.find((item) => item.id === logId);

  if (!log) {
    return null;
  }

  Object.assign(log, updates, {
    updatedAt: new Date(),
  });

  return log;
}

export async function getLogs(): Promise<LogModel[]> {
  if (isPostgresStorage()) {
    const result = await getDatabasePool().query<{
      id: string;
      source: string;
      payload: any;
      status: string;
      created_at: Date;
      updated_at: Date;
      error?: string;
    }>(
      `SELECT id, source, payload, status, created_at, updated_at, error
       FROM gateway_logs ORDER BY id ASC`,
    );
    return result.rows.map((row) => ({
      id: Number(row.id),
      source: row.source,
      payload: row.payload,
      status: row.status,
      createdAt: new Date(row.created_at),
      updatedAt: row.updated_at ? new Date(row.updated_at) : undefined,
      error: row.error,
    }));
  }
  return automationLogs;
}

export async function storeWorkflow(
  workflowId: string,
  workflowData: any,
): Promise<WorkflowModel> {
  if (isPostgresStorage()) {
    const workflow = { ...workflowData, storedAt: new Date() };
    await getDatabasePool().query(
      `INSERT INTO gateway_workflows (workflow_id, data, stored_at)
       VALUES ($1, $2::jsonb, $3)
       ON CONFLICT (workflow_id) DO UPDATE
       SET data = EXCLUDED.data, stored_at = EXCLUDED.stored_at`,
      [workflowId, JSON.stringify(workflow), workflow.storedAt],
    );
    return workflow;
  }

  workflows[workflowId] = {
    ...workflowData,
    storedAt: new Date(),
  };

  return workflows[workflowId];
}

export async function getWorkflow(
  workflowId: string,
): Promise<WorkflowModel | null> {
  if (isPostgresStorage()) {
    const result = await getDatabasePool().query<{ data: WorkflowModel }>(
      'SELECT data FROM gateway_workflows WHERE workflow_id = $1',
      [workflowId],
    );
    return result.rows[0]?.data ?? null;
  }
  return workflows[workflowId] || null;
}

export async function getAllWorkflows(): Promise<WorkflowModel[]> {
  if (isPostgresStorage()) {
    const result = await getDatabasePool().query<{ data: WorkflowModel }>(
      'SELECT data FROM gateway_workflows ORDER BY stored_at DESC',
    );
    return result.rows.map((row) => row.data);
  }
  return Object.values(workflows);
}

export async function setState(
  key: string,
  state: Partial<StateModel>,
): Promise<StateModel> {
  if (isPostgresStorage()) {
    const updatedAt = new Date();
    const removeKeys = Object.entries(state)
      .filter(([field, value]) => field !== 'updatedAt' && value === undefined)
      .map(([field]) => field);
    const patch = Object.fromEntries(
      Object.entries({ ...state, updatedAt }).filter(
        ([, value]) => value !== undefined,
      ),
    );
    const result = await getDatabasePool().query<{ data: StateModel }>(
      `INSERT INTO gateway_states (state_key, data, updated_at)
       VALUES ($1, $2::jsonb, $3)
       ON CONFLICT (state_key) DO UPDATE
       SET data = (gateway_states.data || EXCLUDED.data) - $4::text[],
           updated_at = EXCLUDED.updated_at
       RETURNING data`,
      [key, JSON.stringify(patch), updatedAt, removeKeys],
    );
    return result.rows[0].data;
  }

  trackedStates[key] = {
    ...(trackedStates[key] || {}),
    ...state,
    updatedAt: new Date(),
  };

  return trackedStates[key];
}

export async function getState(key: string): Promise<StateModel> {
  if (isPostgresStorage()) {
    const result = await getDatabasePool().query<{ data: StateModel }>(
      'SELECT data FROM gateway_states WHERE state_key = $1',
      [key],
    );
    return result.rows[0]?.data ?? { status: 'not_found' };
  }
  return (
    trackedStates[key] || {
      status: 'not_found',
    }
  );
}

export async function getAllStates(): Promise<Record<string, StateModel>> {
  if (isPostgresStorage()) {
    const result = await getDatabasePool().query<{
      state_key: string;
      data: StateModel;
    }>('SELECT state_key, data FROM gateway_states ORDER BY state_key');
    return Object.fromEntries(
      result.rows.map((row) => [row.state_key, row.data]),
    );
  }
  return trackedStates;
}

// Aliases for compatibility
export const setWorkflowState = setState;
export const getWorkflowState = getState;
export const getAllWorkflowStates = getAllStates;
