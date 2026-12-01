// FITMORA acceptance pass (item 12): re-verifies the blueprint release checklist
// against the local build. Usage: node tests/acceptance.mjs (server on :3100)
import { chromium } from 'playwright';
import { execSync } from 'child_process';
import fs from 'fs';

const BASE = 'http://localhost:3100';
const DBURL = 'postgres://postgres:gymsaas@127.0.0.1:5433/gymsaas';
const IRON = '8e6518df-2b7a-42c7-9495-fdd94eb65666';
const FLEX = '4ec67f34-3c3d-4e4b-b8b3-7aac6e0d4309';
let pass = 0, fail = 0;
const results = [];
function check(name, ok, detail = '') { ok ? pass++ : fail++; results.push(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? ' - ' + detail : ''}`); }
const fmtINR = (n) => 'Rs\u00A0' + Number(n || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 });

const { Client } = await import('pg');
const db = new Client({ connectionString: DBURL });
await db.connect();
const dq = (t, p) => db.query(t, p).then(r => r.rows);
async function waitRows(sql, params, tries = 20) {
  for (let i = 0; i < tries; i++) {
    const rows = await dq(sql, params);
    if (rows.length) return rows;
    await new Promise(r => setTimeout(r, 500));
  }
  return [];
}

const b = await chromium.launch({ channel: 'chrome', args: ['--no-sandbox'] });
async function session(email, password = 'demo1234') {
  const ctx = await b.newContext();
  const p = await ctx.newPage();
  await p.goto(BASE + '/login', { waitUntil: 'networkidle' });
  await p.fill('input[name="email"]', email);
  await p.fill('input[name="password"]', password);
  await p.keyboard.press('Enter');
  return { ctx, p };
}
async function loginOk(email) {
  const { ctx, p } = await session(email);
  await p.waitForURL(u => !u.pathname.startsWith('/login'), { timeout: 15000 }).catch(() => {});
  const ok = !p.url().includes('/login');
  const err = ok ? '' : (await p.locator('body').innerText()).slice(0, 400);
  return { ctx, p, ok, err };
}

// ---------- 1. Two gyms, independent branding and data ----------
{
  const [iron] = await dq('SELECT display_name, primary_color FROM tenant_branding WHERE tenant_id=$1', [IRON]);
  const [flex] = await dq('SELECT display_name, primary_color FROM tenant_branding WHERE tenant_id=$1', [FLEX]);
  check('two gyms with independent branding', iron.display_name !== flex.display_name && iron.primary_color !== flex.primary_color,
    `${iron.display_name}/${iron.primary_color} vs ${flex.display_name}/${flex.primary_color}`);
  const a = await loginOk('owner@iron-paradise.in');
  const sa = await a.ctx.request.get(BASE + '/portal/settings');
  check('Iron settings shows own identity', (await sa.text()).includes('Iron Paradise'));
  await a.ctx.close();
  const f = await loginOk('owner@flexfit-studio.in');
  const sf = await f.ctx.request.get(BASE + '/portal/settings');
  const body = await sf.text();
  check('FlexFit settings shows own identity only', body.includes('FlexFit') && !body.includes('Iron Paradise'));
  await f.ctx.close();
  const m = await loginOk('member1@iron-paradise.in');
  const home = await m.ctx.request.get(BASE + '/api/v1/member/home');
  check('member app shows correct tenant identity', (await home.text()).includes('Iron Paradise'));
  await m.ctx.close();
}

// ---------- 2. Member registration + assignment + invoice math ----------
let accMemberId, accSubId, accInvId, accInvTotal, accToken, planPrice, planTaxPct, joinFee;
{
  const [plan] = await dq('SELECT id, name, price, tax_pct, joining_fee FROM membership_plans WHERE tenant_id=$1 AND active ORDER BY price LIMIT 1', [IRON]);
  planPrice = Number(plan.price); planTaxPct = Number(plan.tax_pct); joinFee = Number(plan.joining_fee || 0);
  const o = await loginOk('owner@iron-paradise.in');
  await o.p.goto(BASE + '/portal/members', { waitUntil: 'networkidle' });
  await o.p.fill('input[name="full_name"]', 'Acceptance Tester');
  await o.p.fill('input[name="phone"]', '9000000001');
  await o.p.fill('input[name="email"]', 'acceptance.tester@example.local');
  await o.p.click('button:text("Add member")');
  const [mem] = await waitRows("SELECT id, member_number FROM members WHERE tenant_id=$1 AND full_name='Acceptance Tester'", [IRON]);
  check('member registration creates member', !!mem, mem ? mem.member_number : 'missing');
  accMemberId = mem.id;
  const [cred] = await dq('SELECT token FROM attendance_credentials WHERE member_id=$1 AND active', [accMemberId]);
  accToken = cred?.token;
  check('QR credential issued at registration', !!accToken);

  await o.p.goto(BASE + '/portal/members', { waitUntil: 'networkidle' });
  await o.p.selectOption('select[name="member_id"]', accMemberId);
  await o.p.selectOption('select[name="plan_id"]', plan.id);
  await o.p.fill('input[name="starts_on"]', '2026-12-01');
  await o.p.click('button:text("Assign and invoice")');
  const [sub] = await waitRows('SELECT id, status, starts_on, ends_on FROM member_subscriptions WHERE member_id=$1 ORDER BY created_at DESC LIMIT 1', [accMemberId]);
  accSubId = sub?.id;
  check('membership assignment creates subscription', !!sub && sub.status === 'pending_payment', sub?.status);
  const [inv] = await dq('SELECT id, invoice_number, subtotal, tax, total, status FROM invoices WHERE member_id=$1 ORDER BY created_at DESC LIMIT 1', [accMemberId]);
  accInvId = inv?.id;
  const expTax = Math.round(planPrice * planTaxPct / 100 * 100) / 100;
  const expTotal = planPrice + joinFee + expTax;
  accInvTotal = Number(inv?.total);
  check('invoice math: subtotal, GST and total correct',
    Number(inv?.subtotal) === planPrice + joinFee && Number(inv?.tax) === expTax && accInvTotal === expTotal,
    inv ? `${inv.invoice_number} subtotal ${inv.subtotal} tax ${inv.tax} total ${inv.total} (expected ${planPrice + joinFee}/${expTax}/${expTotal})` : 'missing');
  const lines = await dq('SELECT description, amount, tax_pct FROM invoice_lines WHERE invoice_id=$1', [accInvId]);
  check('invoice line items written', lines.length === 2 && Number(lines[0].amount) === planPrice);

  // ---------- 3. Full payment activates the membership ----------
  await o.p.goto(BASE + '/portal/invoices/' + accInvId, { waitUntil: 'networkidle' });
  await o.p.fill('input[name="amount"]', String(accInvTotal));
  await o.p.selectOption('select[name="method"]', 'upi');
  await o.p.click('button:text("Save payment")');
  const [inv2] = (await waitRows("SELECT status, amount_paid FROM invoices WHERE id=$1 AND status='paid'", [accInvId], 20)).length
    ? await waitRows("SELECT status, amount_paid FROM invoices WHERE id=$1 AND status='paid'", [accInvId], 1)
    : await dq('SELECT status, amount_paid FROM invoices WHERE id=$1', [accInvId]);
  const [sub2] = await dq('SELECT status FROM member_subscriptions WHERE id=$1', [accSubId]);
  check('full payment marks invoice paid and activates membership',
    inv2?.status === 'paid' && Number(inv2?.amount_paid) === accInvTotal && sub2?.status === 'active',
    `invoice ${inv2?.status}/${inv2?.amount_paid}, sub ${sub2?.status}`);

  // ---------- 4. Freeze and unfreeze ----------
  await o.p.goto(BASE + '/portal/members', { waitUntil: 'networkidle' });
  const row = o.p.locator('tr', { hasText: 'Acceptance Tester' });
  await row.locator('button:text("Freeze")').click();
  const [fz] = await waitRows("SELECT status FROM member_subscriptions WHERE id=$1 AND status='frozen'", [accSubId]);
  check('freeze works', fz?.status === 'frozen', fz?.status);
  await o.p.goto(BASE + '/portal/members', { waitUntil: 'networkidle' });
  await o.p.locator('tr', { hasText: 'Acceptance Tester' }).locator('button:text("Unfreeze")').click();
  const [ufz] = await waitRows("SELECT status FROM member_subscriptions WHERE id=$1 AND status='active'", [accSubId]);
  check('unfreeze works', ufz?.status === 'active', ufz?.status);

  // ---------- 5. Renewal from the dashboard ----------
  await dq('UPDATE member_subscriptions SET ends_on = current_date + 2 WHERE id=$1', [accSubId]);
  await o.p.goto(BASE + '/portal', { waitUntil: 'networkidle' });
  await o.p.locator('tr', { hasText: 'Acceptance Tester' }).locator('a:text("Renew")').click();
  await o.p.waitForURL('**/renew', { timeout: 15000 });
  await o.p.fill('input[name="amount"]', '0');
  await o.p.click('button:text("Renew and record payment")');
  const subs = await waitRows('SELECT id, status FROM member_subscriptions WHERE member_id=$1 ORDER BY created_at DESC OFFSET 1', [accMemberId]).then(async r => r.length ? dq('SELECT id, status FROM member_subscriptions WHERE member_id=$1 ORDER BY created_at DESC', [accMemberId]) : dq('SELECT id, status FROM member_subscriptions WHERE member_id=$1 ORDER BY created_at DESC', [accMemberId]));
  const [renInv] = await dq('SELECT id, total, status FROM invoices WHERE member_id=$1 ORDER BY created_at DESC LIMIT 1', [accMemberId]);
  check('renewal creates next membership and invoice', subs.length === 2 && !!renInv && renInv.id !== accInvId,
    `${subs.length} subs, new invoice ${renInv?.status}`);

  // ---------- 6. Partial payment and outstanding balance ----------
  const half = Math.round(Number(renInv.total) / 2 * 100) / 100;
  await o.p.goto(BASE + '/portal/invoices/' + renInv.id, { waitUntil: 'networkidle' });
  await o.p.fill('input[name="amount"]', String(half));
  await o.p.selectOption('select[name="method"]', 'cash');
  await o.p.click('button:text("Save payment")');
  const [pInv] = await waitRows("SELECT status, amount_paid, total FROM invoices WHERE id=$1 AND status='partial'", [renInv.id]);
  const bal = Number(pInv.total) - Number(pInv.amount_paid);
  check('partial payment: status, paid amount and balance correct',
    pInv?.status === 'partial' && Number(pInv?.amount_paid) === half && Math.abs(bal - (Number(renInv.total) - half)) < 0.01,
    `paid ${pInv?.amount_paid} of ${pInv?.total}, balance ${bal}`);

  // ---------- 7. QR attendance rules ----------
  const c1 = await (await o.ctx.request.post(BASE + '/api/portal/checkin', { data: { token: accToken } })).json();
  check('QR check-in accepted for active member', c1.result === 'ok', `${c1.result}: ${c1.msg || ''}`);
  const c2 = await (await o.ctx.request.post(BASE + '/api/portal/checkin', { data: { token: accToken } })).json();
  check('duplicate scan same day blocked', c2.result === 'denied_duplicate', c2.result);
  const bad = await (await o.ctx.request.post(BASE + '/api/portal/checkin', { data: { token: 'deadbeef'.repeat(8) } })).json();
  check('unknown QR token denied', String(bad.result).startsWith('denied'), bad.result);
  const [origEnd] = await dq('SELECT ends_on FROM member_subscriptions WHERE id=$1', [accSubId]);
  await dq('UPDATE member_subscriptions SET ends_on = current_date - 1 WHERE id=$1', [accSubId]);
  const c3 = await (await o.ctx.request.post(BASE + '/api/portal/checkin', { data: { token: accToken } })).json();
  check('expired membership check-in denied', c3.result === 'denied_expired', c3.result);
  await dq('UPDATE member_subscriptions SET ends_on=$1 WHERE id=$2', [origEnd.ends_on, accSubId]);
  await o.ctx.close();
}

// ---------- 8. Website lead capture ----------
{
  const r = await (await b.newContext()).request.post(BASE + '/api/lead', {
    data: { name: 'Acceptance Lead', gym_name: 'Acceptance Fitness Co', phone: '9111111111', city: 'Pune', consent: true }
  });
  check('website lead captured', r.status() === 200 && (await r.json()).ok === true, `status ${r.status()}`);
  const [lead] = await dq("SELECT id FROM leads WHERE gym_name='Acceptance Fitness Co'");
  check('lead stored', !!lead);
  const a = await loginOk('owner@fitmora.local');
  const page = await a.ctx.request.get(BASE + '/admin/leads');
  check('lead visible in Super Admin', (await page.text()).includes('Acceptance Fitness Co'));
  await a.ctx.close();
}

// ---------- 9. Super Admin tenant suspend/reactivate (enforced) ----------
{
  const a = await loginOk('owner@fitmora.local');
  await a.p.goto(BASE + '/admin', { waitUntil: 'networkidle' });
  const flexRow = a.p.locator('tr', { hasText: 'FlexFit' });
  await flexRow.locator('select[name="status"]').selectOption('suspended');
  await flexRow.locator('button:text("Set")').click();
  const [t1] = await waitRows("SELECT status FROM tenants WHERE id=$1 AND status='suspended'", [FLEX]);
  check('suspend sets tenant status', t1?.status === 'suspended', t1?.status);
  const f = await loginOk('owner@flexfit-studio.in');
  check('suspended tenant cannot sign in', !f.ok && /suspended/i.test(f.err), f.ok ? 'login succeeded!' : 'blocked with message');
  await f.ctx.close();
  await a.p.goto(BASE + '/admin', { waitUntil: 'networkidle' });
  const row2 = a.p.locator('tr', { hasText: 'FlexFit' });
  await row2.locator('select[name="status"]').selectOption('active');
  await row2.locator('button:text("Set")').click();
  await waitRows("SELECT status FROM tenants WHERE id=$1 AND status='active'", [FLEX]);
  const g = await loginOk('owner@flexfit-studio.in');
  check('reactivated tenant signs in again', g.ok);
  await g.ctx.close();
  await a.ctx.close();
}

// ---------- 10. Reports reconcile to underlying records ----------
{
  const [{ total }] = await dq(`SELECT coalesce(sum(amount),0)::numeric AS total FROM payments WHERE tenant_id=$1 AND status='succeeded' AND created_at >= date_trunc('month', now())`, [IRON]);
  const o = await loginOk('owner@iron-paradise.in');
  const rep = await o.ctx.request.get(BASE + '/portal/reports');
  const body = await rep.text();
  check('reports collected-this-month reconciles to payments table', body.includes(fmtINR(total)), fmtINR(total));
  await o.ctx.close();
}

// ---------- 11. Legal, pricing and support surfaces ----------
{
  const ctx = await b.newContext();
  for (const [path, marker] of [['/pricing', 'Pro'], ['/faq', '?'], ['/legal', 'Privacy'], ['/forgot', 'password'], ['/demo', 'demo']]) {
    const r = await ctx.request.get(BASE + path);
    check(`public page ${path}`, r.status() === 200 && (await r.text()).toLowerCase().includes(marker.toLowerCase()), `status ${r.status()}`);
  }
  await ctx.close();
}

// ---------- 12. Backup artifact ----------
{
  execSync('node scripts/backup.mjs', { stdio: 'pipe' });
  const dir = fs.readdirSync('backups').filter(f => f.endsWith('.json')).sort();
  const latest = JSON.parse(fs.readFileSync('backups/' + dir[dir.length - 1], 'utf8'));
  const tables = Object.keys(latest.tables || latest);
  check('fresh backup written with all tables', tables.length >= 50, `${tables.length} tables in ${dir[dir.length - 1]}`);
}

// ---------- cleanup ----------
{
  await dq('DELETE FROM payments WHERE member_id=$1', [accMemberId]);
  await dq('DELETE FROM invoice_lines WHERE invoice_id IN (SELECT id FROM invoices WHERE member_id=$1)', [accMemberId]);
  await dq('DELETE FROM invoices WHERE member_id=$1', [accMemberId]);
  await dq('DELETE FROM subscription_events WHERE subscription_id IN (SELECT id FROM member_subscriptions WHERE member_id=$1)', [accMemberId]);
  await dq('DELETE FROM member_subscriptions WHERE member_id=$1', [accMemberId]);
  await dq('DELETE FROM attendance_events WHERE member_id=$1', [accMemberId]);
  await dq('DELETE FROM checkin_requests WHERE member_id=$1', [accMemberId]);
  await dq('DELETE FROM attendance_credentials WHERE member_id=$1', [accMemberId]);
  await dq('DELETE FROM members WHERE id=$1', [accMemberId]);
  await dq("DELETE FROM leads WHERE gym_name='Acceptance Fitness Co'");
  await dq("DELETE FROM login_attempts WHERE email IN ('owner@flexfit-studio.in') AND NOT ok");
  results.push('cleanup done');
}

await db.end();
await b.close();
console.log(results.join('\n'));
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
