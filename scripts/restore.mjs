// Restore a backup JSON into a fresh database (drops existing rows). Run: node scripts/restore.mjs <backup.json> <target-db-url>
import { Client } from 'pg';
import { readFileSync } from 'fs';
const [file, target] = process.argv.slice(2);
const dump = JSON.parse(readFileSync(file, 'utf8'));
const c = new Client({ connectionString: target });
await c.connect();
await c.query("SET session_replication_role = $$replica$$");
const order = ['tenants', 'tenant_branding', 'saas_plans', 'tenant_subscriptions', 'users', 'branches', 'members', 'membership_plans', 'member_subscriptions', 'subscription_events', 'trainers', 'trainer_assignments', 'pt_packages', 'pt_sessions', 'class_types', 'class_sessions', 'bookings', 'exercises', 'workout_plans', 'workout_plan_days', 'diet_plans', 'invoices', 'invoice_lines', 'credit_notes', 'payments', 'payment_allocations', 'items', 'stock_moves', 'attendance_events', 'checkin_requests', 'devices', 'device_credentials', 'member_devices', 'announcements', 'notifications', 'leads', 'expenses', 'support_tickets', 'saas_invoices', 'password_resets', 'audit_log', 'login_attempts', 'member_metrics', 'checkins'];
const names = Object.keys(dump.tables);
const sorted = [...order.filter(t => names.includes(t)), ...names.filter(t => !order.includes(t))];
let total = 0;
const existing = (await c.query(`SELECT table_name FROM information_schema.tables WHERE table_schema='public'`)).rows.map(r => r.table_name);
const present = sorted.filter(t => existing.includes(t));
await c.query('TRUNCATE ' + present.map(t => `"${t}"`).join(',') + ' CASCADE').catch(e => console.log('truncate:', e.message));
for (const t of sorted) {
  if (!existing.includes(t)) { console.log('skip (no table):', t); continue; }
  const rows = dump.tables[t];
  if (!rows.length) continue;
  const cols = Object.keys(rows[0]);
  for (const r of rows) {
    const vals = cols.map(k => typeof r[k] === 'object' && r[k] !== null ? JSON.stringify(r[k]) : r[k]);
    await c.query(`INSERT INTO "${t}"(${cols.map(x => `"${x}"`).join(',')}) OVERRIDING SYSTEM VALUE VALUES(${cols.map((_, i) => '$' + (i + 1)).join(',')}) ON CONFLICT DO NOTHING`, vals);
  }
  total += rows.length;
}
await c.end();
console.log(`restored ${total} rows into ${sorted.length} tables`);
