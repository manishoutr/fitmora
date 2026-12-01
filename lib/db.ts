import { Pool } from 'pg';
const g = globalThis;
const ssl = process.env.DATABASE_SSL === 'require' ? { rejectUnauthorized: false } : undefined;
if (!g._fitmoraPool) g._fitmoraPool = new Pool({ connectionString: process.env.DATABASE_URL, max: 8, ssl });
export const pool = g._fitmoraPool;
export async function q(text: string, params: any[] = []) { return pool.query(text, params); }
export async function tx(fn) {
  const c = await pool.connect();
  try { await c.query('BEGIN'); const r = await fn(c); await c.query('COMMIT'); return r; }
  catch (e) { await c.query('ROLLBACK'); throw e; } finally { c.release(); }
}
