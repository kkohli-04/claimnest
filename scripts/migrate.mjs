import { readFile } from 'node:fs/promises';
import pg from 'pg';

const url = process.env.DATABASE_URL ?? process.env.POSTGRES_URL;
if (!url) {
  console.warn('No DATABASE_URL yet. The site will build and show setup steps until a database is connected.');
  process.exit(0);
}
const client = new pg.Client({ connectionString: url });
await client.connect();
try {
  await client.query('BEGIN');
  await client.query('SELECT pg_advisory_xact_lock(724001)'); // two deploys at once must not collide
  await client.query(await readFile(new URL('../db/schema.sql', import.meta.url), 'utf8'));
  await client.query('COMMIT');
  console.log('Database is ready.');
} finally {
  await client.end();
}
