import 'server-only';
import pg from 'pg';

pg.types.setTypeParser(20, Number); // bigint: paise and counts stay well under 2^53
pg.types.setTypeParser(1700, Number);
pg.types.setTypeParser(1082, (v) => v); // dates stay as YYYY-MM-DD

const url = process.env.DATABASE_URL ?? process.env.POSTGRES_URL;
export const hasDatabase = Boolean(url);

const shared = globalThis as unknown as { pool?: pg.Pool };
const pool = () => (shared.pool ??= new pg.Pool({ connectionString: url, max: 5, idleTimeoutMillis: 10_000 }));

export type Db = { query: pg.Pool['query'] };

export async function rows<T>(sql: string, params: unknown[] = [], db: Db = pool()): Promise<T[]> {
  return (await db.query(sql, params)).rows as T[];
}
export async function one<T>(sql: string, params: unknown[] = [], db: Db = pool()): Promise<T | undefined> {
  return (await rows<T>(sql, params, db))[0];
}
/** Everything inside happens together or not at all. */
export async function tx<T>(work: (db: Db) => Promise<T>): Promise<T> {
  const client = await pool().connect();
  try {
    await client.query('BEGIN');
    const result = await work(client as unknown as Db);
    await client.query('COMMIT');
    return result;
  } catch (error) {
    await client.query('ROLLBACK').catch(() => {});
    throw error;
  } finally {
    client.release();
  }
}
export const isDuplicate = (error: unknown) => (error as { code?: string })?.code === '23505';
