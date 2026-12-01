// FITMORA security suite (item 14): tenant isolation, role permissions,
// brute-force lockout, upload rules, data export. Runs against the local build.
// Usage: node tests/security.mjs   (server on :3100)
import { chromium } from 'playwright';

const BASE = 'http://localhost:3100';
const IRON = { invoice: '6f1e8832-9dd5-4997-a055-6ab0af21d590', exercise: '95ec1e68-89bc-478f-81b7-eeb171f81914', member: '1c81e71a-76f7-46d2-b098-a370469f6905' };
let pass = 0, fail = 0;
const results = [];
function check(name, ok, detail = '') { ok ? pass++ : fail++; results.push(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? ' - ' + detail : ''}`); }

const b = await chromium.launch({ channel: 'chrome', args: ['--no-sandbox'] });

async function session(email) {
  const ctx = await b.newContext();
  const p = await ctx.newPage();
  await p.goto(BASE + '/login', { waitUntil: 'networkidle' });
  await p.fill('input[name="email"]', email);
  await p.fill('input[name="password"]', 'demo1234');
  await p.keyboard.press('Enter');
  await p.waitForURL(u => !u.pathname.startsWith('/login'), { timeout: 15000 });
  return { ctx, p };
}

// 1. Unauthenticated users are redirected to /login from every area
{
  const ctx = await b.newContext();
  for (const path of ['/portal', '/portal/members', '/admin', '/admin/billing', '/member', '/portal/pos']) {
    const r = await ctx.request.get(BASE + path, { maxRedirects: 0 });
    check(`unauth ${path} redirected`, [302, 307, 308].includes(r.status()), `status ${r.status()}`);
  }
  const api = await ctx.request.get(BASE + '/api/v1/member/home');
  check('unauth member API rejected', api.status() === 401, `status ${api.status()}`);
  await ctx.close();
}

// 2. Tenant isolation: FlexFit (tenant B) cannot see Iron Paradise (tenant A) data
{
  const { ctx } = await session('owner@flexfit-studio.in');
  const inv = await ctx.request.get(BASE + '/portal/invoices/' + IRON.invoice, { maxRedirects: 0 });
  const body = await inv.text();
  check('cross-tenant invoice page shows nothing', !body.includes('IP-2627') && !body.includes('Aarav'), `status ${inv.status()}`);
  const mem = await ctx.request.get(BASE + '/portal/members/' + IRON.member, { maxRedirects: 0 });
  check('cross-tenant member page shows nothing', !(await mem.text()).includes('Aarav Sahoo'), `status ${mem.status()}`);
  const media = await ctx.request.get(BASE + '/api/v1/media/exercises/' + IRON.exercise);
  check('cross-tenant exercise media 404', media.status() === 404, `status ${media.status()}`);
  const fd = new FormData();
  fd.append('exercise_id', IRON.exercise);
  fd.append('file', new Blob([new Uint8Array(100)], { type: 'video/mp4' }), 'x.mp4');
  const up = await ctx.request.post(BASE + '/api/v1/exercises/video', { multipart: { exercise_id: IRON.exercise, file: { name: 'x.mp4', mimeType: 'video/mp4', buffer: Buffer.alloc(100) } } });
  check('cross-tenant video upload 404', up.status() === 404, `status ${up.status()}`);
  await ctx.close();
}

// 3. Role permissions: accountant cannot open members, trainer cannot open invoices
{
  const { ctx } = await session('accounts@iron-paradise.in');
  const r = await ctx.request.get(BASE + '/portal/members', { maxRedirects: 0 });
  const body = await r.text();
  check('accountant blocked from members', [302, 307].includes(r.status()) || !body.includes('Add member'), `status ${r.status()}`);
  await ctx.close();
}
{
  const { ctx } = await session('santosh@iron-paradise.in');
  const r = await ctx.request.get(BASE + '/portal/invoices', { maxRedirects: 0 });
  const body = await r.text();
  check('trainer blocked from invoices', [302, 307].includes(r.status()) || !body.includes('GST'), `status ${r.status()}`);
  await ctx.close();
}
{
  // member role cannot enter the staff portal
  const { ctx } = await session('member1@iron-paradise.in');
  const r = await ctx.request.get(BASE + '/portal', { maxRedirects: 0 });
  check('member blocked from staff portal', [302, 307].includes(r.status()), `status ${r.status()}`);
  const s = await ctx.request.get(BASE + '/portal/settings', { maxRedirects: 0 });
  check('member blocked from settings', [302, 307].includes(s.status()), `status ${s.status()}`);
  await ctx.close();
}
{
  // super admin area off-limits to gym owners
  const { ctx } = await session('owner@iron-paradise.in');
  const r = await ctx.request.get(BASE + '/admin', { maxRedirects: 0 });
  check('gym owner blocked from super admin', [302, 307].includes(r.status()), `status ${r.status()}`);
  await ctx.close();
}

// 4. Upload rules: bad mime and oversize rejected
{
  const { ctx } = await session('owner@iron-paradise.in');
  const bad = await ctx.request.post(BASE + '/api/v1/exercises/video', { multipart: { exercise_id: IRON.exercise, file: { name: 'x.exe', mimeType: 'application/x-msdownload', buffer: Buffer.alloc(50) } } });
  check('non-video upload rejected', bad.status() === 400, `status ${bad.status()}`);
  const big = await ctx.request.post(BASE + '/api/v1/exercises/video', { multipart: { exercise_id: IRON.exercise, file: { name: 'x.mp4', mimeType: 'video/mp4', buffer: Buffer.alloc(26 * 1024 * 1024) } } });
  check('oversize upload rejected', big.status() === 400, `status ${big.status()}`);
  await ctx.close();
}

// 5. Brute-force lockout: 5 bad passwords lock the 6th
{
  const ctx = await b.newContext();
  const p = await ctx.newPage();
  let lastError = '';
  for (let i = 0; i < 6; i++) {
    await p.goto(BASE + '/login', { waitUntil: 'networkidle' });
    await p.fill('input[name="email"]', 'desk@iron-paradise.in');
    await p.fill('input[name="password"]', 'wrong-pass-' + i);
    await p.keyboard.press('Enter');
    await p.waitForTimeout(1200);
    lastError = await p.locator('body').innerText();
  }
  check('6th bad login is locked out', /too many failed attempts/i.test(lastError));
  await ctx.close();
  // clean up so later runs are not locked
  const { Client } = await import('pg');
  const c = new Client({ connectionString: 'postgres://postgres:gymsaas@127.0.0.1:5433/gymsaas' });
  await c.connect();
  await c.query("DELETE FROM login_attempts WHERE email='desk@iron-paradise.in' AND NOT ok");
  await c.end();
}

// 6. Member data export returns own data only
{
  const { ctx } = await session('member1@iron-paradise.in');
  const r = await ctx.request.get(BASE + '/api/v1/member/export');
  const j = await r.json().catch(() => null);
  check('member export works', r.status() === 200 && j?.profile?.member_number === 'M1001', `status ${r.status()}`);
  check('export contains only own data', JSON.stringify(j).includes('Aarav') && !JSON.stringify(j).includes('Priya Das'), '');
  await ctx.close();
}

await b.close();
console.log(results.join('\n'));
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
