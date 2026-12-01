const { Client } = require('pg'); const fs = require('fs'); const path = require('path');
(async () => {
  const c = new Client({ connectionString: process.env.DATABASE_URL || 'postgres://postgres:gymsaas@127.0.0.1:5433/gymsaas', ssl: process.env.DATABASE_SSL === 'require' ? { rejectUnauthorized: false } : undefined });
  await c.connect();
  await c.query(`CREATE TABLE IF NOT EXISTS _migrations (name text PRIMARY KEY, applied_at timestamptz DEFAULT now())`);
  const done = (await c.query('SELECT name FROM _migrations')).rows.map(r => r.name);
  for (const f of fs.readdirSync('migrations').filter(f => f.endsWith('.sql')).sort()) {
    if (done.includes(f)) { console.log('skip', f); continue; }
    await c.query('BEGIN');
    try { await c.query(fs.readFileSync(path.join('migrations', f), 'utf8')); await c.query('INSERT INTO _migrations(name) VALUES($1)', [f]); await c.query('COMMIT'); console.log('applied', f); }
    catch (e) { await c.query('ROLLBACK'); throw e; }
  }
  await c.end(); console.log('migrations ok');
})().catch(e => { console.error(e.message); process.exit(1); });
