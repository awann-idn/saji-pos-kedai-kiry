import { drizzle as drizzlePg, NodePgDatabase } from 'drizzle-orm/node-postgres';
import type { PgliteDatabase } from 'drizzle-orm/pglite';
import pg from 'pg';
import fs from 'node:fs';
import path from 'node:path';
import * as schema from './schema.js';

export type AppDb = PgliteDatabase<typeof schema> | NodePgDatabase<typeof schema>;

let dbInstance: AppDb | null = null;
let rawExecutor: ((sql: string) => Promise<void>) | null = null;
export let dbDriver: 'postgres' | 'pglite' = 'postgres';

export function getDb(): AppDb {
  if (dbInstance) return dbInstance;

  const databaseUrl = process.env.DATABASE_URL?.trim();
  if (databaseUrl) {
    const isServerless = Boolean(process.env.VERCEL);
    const pool = new pg.Pool({
      connectionString: databaseUrl,
      ssl:
        databaseUrl.includes('supabase') || databaseUrl.includes('neon')
          ? { rejectUnauthorized: false }
          : undefined,
      max: isServerless ? 3 : 10,
      min: isServerless ? 0 : 1,
      idleTimeoutMillis: 30000,
      keepAlive: true,
    });
    dbInstance = drizzlePg(pool, { schema });
    rawExecutor = async (sql: string) => {
      await pool.query(sql);
    };
    dbDriver = 'postgres';
    return dbInstance;
  }

  if (process.env.VERCEL) {
    throw new Error('DATABASE_URL environment variable is required when running on Vercel');
  }

  throw new Error('Database not initialized. Call initDb() first for PGlite local mode.');
}

export async function initDb(): Promise<AppDb> {
  if (dbInstance) return dbInstance;
  if (process.env.DATABASE_URL?.trim() || process.env.VERCEL) {
    return getDb();
  }

  // Dynamic import PGlite hanya untuk local dev tanpa DATABASE_URL
  const { PGlite } = await import('@electric-sql/pglite');
  const { drizzle: drizzlePglite } = await import('drizzle-orm/pglite');
  const dataDir = path.resolve(process.env.PGLITE_DATA_DIR || './data/pglite');
  fs.mkdirSync(dataDir, { recursive: true });
  const client = new PGlite(dataDir);
  dbInstance = drizzlePglite(client, { schema });
  rawExecutor = async (sql: string) => {
    await client.exec(sql);
  };
  dbDriver = 'pglite';
  return dbInstance;
}

export async function execRawSql(sql: string): Promise<void> {
  if (!rawExecutor) await initDb();
  if (!rawExecutor) throw new Error('Database executor not initialized');
  await rawExecutor(sql);
}
