import { PGlite } from '@electric-sql/pglite';
import { drizzle as drizzlePglite, PgliteDatabase } from 'drizzle-orm/pglite';
import { drizzle as drizzlePg, NodePgDatabase } from 'drizzle-orm/node-postgres';
import pg from 'pg';
import fs from 'node:fs';
import path from 'node:path';
import * as schema from './schema.js';

export type AppDb = PgliteDatabase<typeof schema> | NodePgDatabase<typeof schema>;

let dbInstance: AppDb | null = null;
let rawExecutor: ((sql: string) => Promise<void>) | null = null;
export let dbDriver: 'postgres' | 'pglite' = 'pglite';

export function getDb(): AppDb {
  if (dbInstance) return dbInstance;

  const databaseUrl = process.env.DATABASE_URL?.trim();
  if (databaseUrl) {
    const isServerless = Boolean(process.env.VERCEL);
    const pool = new pg.Pool({
      connectionString: databaseUrl,
      ssl: databaseUrl.includes('supabase') || databaseUrl.includes('neon') ? { rejectUnauthorized: false } : undefined,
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
  if (!rawExecutor) getDb();
  if (!rawExecutor) throw new Error('Database executor not initialized');
  await rawExecutor(sql);
}
