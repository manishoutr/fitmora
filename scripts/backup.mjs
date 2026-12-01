// Logical backup: every table to one JSON file. Run: node scripts/backup.mjs [outfile]
import { Client } from 'pg';
import { writeFileSync, mkdirSync } from 'fs';
const url = process.env.DATABASE_URL || 'postgres://postgres:gymsaas@127.0.0.1:5433/gymsaas';
const out = process.argv[2] || `backups/gymsaas-${new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-')}.json`;
const c = new Client({ connectionString: url });
await c.connect();
const tables = (await c.query(`SELECT table_name FROM information_schema.tables WHERE table_schema='public' ORDER BY table_name`)).rows.map(r => r.table_name);
const dump = { created_at: new Date().toISOString(), tables: {} };
for (const t of tables) dump.tables[t] = (await c.query(`SELECT * FROM "${t}"`)).rows;
await c.end();
mkdirSync('backups', { recursive: true });
writeFileSync(out, JSON.stringify(dump));
console.log(`backup: ${out} (${tables.length} tables, ${Object.values(dump.tables).reduce((s, r) => s + r.length, 0)} rows)`);
