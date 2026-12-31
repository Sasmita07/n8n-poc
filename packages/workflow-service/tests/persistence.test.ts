import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { envConfig } from '../src/config/env.config';
import {
  addLog,
  getAllStates,
  getLogs,
  getState,
  getWorkflow,
  resetState,
  setState,
  storeWorkflow,
  updateLog,
} from '../src/gateways/db/automation-store.adapter';
import {
  getAiDecisionEvent,
  storeAiDecisionEvent,
} from '../src/gateways/db/ai-decision-store.adapter';
import {
  closeDatabase,
  initializeDatabase,
} from '../src/gateways/db/database.adapter';

const testDatabaseUrl = process.env.PHASE4_TEST_DATABASE_URL;

describe('storage configuration', () => {
  it('fails fast when PostgreSQL is selected without a database URL', async () => {
    const previousDriver = envConfig.storageDriver;
    const previousDatabaseUrl = envConfig.databaseUrl;
    envConfig.storageDriver = 'postgres';
    envConfig.databaseUrl = undefined;
    try {
      await expect(initializeDatabase()).rejects.toThrow(
        'DATABASE_URL is required when STORAGE_DRIVER=postgres',
      );
    } finally {
      envConfig.storageDriver = previousDriver;
      envConfig.databaseUrl = previousDatabaseUrl;
    }
  });
});

describe.skipIf(!testDatabaseUrl)('PostgreSQL persistence adapter', () => {
  beforeAll(async () => {
    envConfig.storageDriver = 'postgres';
    envConfig.databaseUrl = testDatabaseUrl;
    await initializeDatabase();
    await resetState();
  });

  afterAll(async () => {
    await resetState();
    await closeDatabase();
    envConfig.storageDriver = 'memory';
  });

  it('round-trips durable states, logs, workflow metadata, and AI events', async () => {
    await setState('approval:persistence-check', {
      id: 'persistence-check',
      status: 'pending',
      error: 'temporary',
    });
    await setState('approval:persistence-check', {
      status: 'approved',
      error: undefined,
    });

    const state = await getState('approval:persistence-check');
    expect(state.status).toBe('approved');
    expect(state).not.toHaveProperty('error');
    expect((await getAllStates())['approval:persistence-check'].status).toBe(
      'approved',
    );

    const log = await addLog(
      { event: 'persisted' },
      'webhook/persistence-check',
    );
    await updateLog(log.id, { status: 'completed' });
    expect((await getLogs()).find((entry) => entry.id === log.id)?.status).toBe(
      'completed',
    );

    await storeWorkflow('workflow-persistence-check', {
      id: 'workflow-persistence-check',
      name: 'Persistence check',
    });
    expect((await getWorkflow('workflow-persistence-check'))?.name).toBe(
      'Persistence check',
    );

    const event = {
      event: 'ai.decision' as const,
      decisionId: '00000000-0000-4000-8000-000000000004',
      workflowId: 'workflow-persistence-check',
      recommendation: 'needs_review' as const,
      riskLevel: 'low' as const,
      summary: 'Persistence test',
      rationale: 'Integration test event',
      humanReviewRequired: true as const,
      createdAt: new Date().toISOString(),
    };
    await storeAiDecisionEvent(event);

    await closeDatabase();
    await initializeDatabase();

    expect((await getState('approval:persistence-check')).status).toBe(
      'approved',
    );
    expect((await getLogs()).find((entry) => entry.id === log.id)?.status).toBe(
      'completed',
    );
    expect((await getWorkflow('workflow-persistence-check'))?.name).toBe(
      'Persistence check',
    );
    expect(await getAiDecisionEvent(event.decisionId)).toEqual(event);
  });
});
