import pg from 'pg';
import { readFile } from 'node:fs/promises';

export function createPool(connectionString = process.env.DATABASE_URL) {
  if (!connectionString) throw new Error('Set DATABASE_URL in .env.');
  return new pg.Pool({ connectionString });
}

export async function setupDatabase(pool) {
  const schema = await readFile(new URL('./schema.sql', import.meta.url), 'utf8');
  await pool.query(schema);
}
