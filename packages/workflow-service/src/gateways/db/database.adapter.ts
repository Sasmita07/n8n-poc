import { Pool, type PoolClient } from 'pg';
import { envConfig } from '../../config/env.config';

const schemaVersion = 1;
let pool: Pool | undefined;

export function isPostgresStorage(): boolean {
  return envConfig.storageDriver === 'postgres';
}

export function getDatabasePool(): Pool {
  if (!isPostgresStorage()) {
    throw new Error('PostgreSQL storage is not enabled');
  }
  if (!pool) {
    if (!envConfig.databaseUrl) {
      throw new Error('DATABASE_URL is required when STORAGE_DRIVER=postgres');
    }
    pool = new Pool({ connectionString: envConfig.databaseUrl });
  }
  return pool;
}

async function applyMigrations(client: PoolClient): Promise<void> {
  await client.query(`
    CREATE TABLE IF NOT EXISTS workflow_service_migrations (
      version INTEGER PRIMARY KEY,
      applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `);

  const result = await client.query<{ version: number }>(
    'SELECT version FROM workflow_service_migrations WHERE version = $1',
    [schemaVersion],
  );
  if (result.rowCount) return;

  await client.query(`
    CREATE TABLE IF NOT EXISTS gateway_states (
      state_key TEXT PRIMARY KEY,
      data JSONB NOT NULL,
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
    CREATE TABLE IF NOT EXISTS gateway_logs (
      id BIGSERIAL PRIMARY KEY,
      source TEXT NOT NULL,
      payload JSONB,
      status TEXT NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ,
      error TEXT
    );
    CREATE INDEX IF NOT EXISTS gateway_logs_created_at_idx
      ON gateway_logs (created_at DESC);
    CREATE TABLE IF NOT EXISTS gateway_workflows (
      workflow_id TEXT PRIMARY KEY,
      data JSONB NOT NULL,
      stored_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
    CREATE TABLE IF NOT EXISTS ai_decision_events (
      decision_id TEXT PRIMARY KEY,
      data JSONB NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `);
  await client.query(
    'INSERT INTO workflow_service_migrations (version) VALUES ($1) ON CONFLICT DO NOTHING',
    [schemaVersion],
  );
}

export async function initializeDatabase(): Promise<void> {
  if (!isPostgresStorage()) {
    if (!['memory', 'postgres'].includes(envConfig.storageDriver)) {
      throw new Error('STORAGE_DRIVER must be either "memory" or "postgres"');
    }
    console.warn(
      '⚠️ Using in-memory storage; state will be lost on restart. Set STORAGE_DRIVER=postgres and DATABASE_URL for durable storage.',
    );
    return;
  }

  const db = getDatabasePool();
  const client = await db.connect();
  let migrationError: unknown;
  try {
    await client.query('BEGIN');
    await applyMigrations(client);
    await client.query('COMMIT');
    console.log(`✅ PostgreSQL storage ready (schema v${schemaVersion})`);
  } catch (error) {
    await client.query('ROLLBACK');
    migrationError = error;
  } finally {
    client.release();
  }
  if (migrationError) {
    await db.end();
    pool = undefined;
    throw migrationError;
  }
}

export async function closeDatabase(): Promise<void> {
  if (!pool) return;
  await pool.end();
  pool = undefined;
}
