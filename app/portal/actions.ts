'use server';
import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { q, tx } from '../../lib/db';
import { currentUser, can, hashPassword } from '../../lib/auth';
import { audit } from '../../lib/audit';
import crypto from 'crypto';
import { hasFeature, memberLimitStatus, tierFor } from '../../lib/entitlements';
import { doCheckIn } from '../../lib/attendance';

async function me(perm: string) {
  const u = await currentUser();
  if (!u || !u.tenant_id) redirect('/login');
  if (!can(u, perm)) throw new Error(`Not permitted: ${perm}`);
  return u;
}

export async function addMember(fd: FormData) {
  const u = await me('members');
  const name = String(fd.get('full_name') || '').trim();
  if (!name) throw new Error('Name required');
  const idem = String(fd.get('idem') || '');
  if (idem) {
    const d = await q('INSERT INTO action_dedupe(tenant_id,dedupe_key) VALUES($1,$2) ON CONFLICT DO NOTHING RETURNING dedupe_key', [u.tenant_id, idem]);
    if (!d.rowCount) { revalidatePath('/portal/members'); return; }
  }
  const lim = await memberLimitStatus(u.tenant_id);
  if (lim.reached) redirect('/portal/members?notice=limit&plan=' + encodeURIComponent(lim.plan) + '&n=' + lim.limit);
  const n = await q('SELECT count(*)::int AS c FROM members WHERE tenant_id=$1', [u.tenant_id]);
  const num = 'M' + (1001 + n.rows[0].c);
  const r = await q(`INSERT INTO members(tenant_id,member_number,full_name,phone,email,branch_id) VALUES($1,$2,$3,$4,$5,$6) RETURNING id`,
    [u.tenant_id, num, name, String(fd.get('phone') || ''), String(fd.get('email') || ''), u.branch_id]);
  await q('INSERT INTO attendance_credentials(tenant_id,member_id,token) VALUES($1,$2,$3)', [u.tenant_id, r.rows[0].id, crypto.randomBytes(16).toString('hex')]);
  await audit({ tenantId: u.tenant_id, actor: u, action: 'member.created', entity: 'members', entityId: r.rows[0].id, after: { name, num } });
  revalidatePath('/portal/members');
}

export async function setMemberStatus(fd: FormData) {
  const u = await me('members');
  const id = String(fd.get('member_id')); const status = String(fd.get('status'));
  await q('UPDATE members SET status=$1 WHERE id=$2 AND tenant_id=$3', [status, id, u.tenant_id]);
  await audit({ tenantId: u.tenant_id, actor: u, action: 'member.status_changed', entity: 'members', entityId: id, after: { status } });
  revalidatePath('/portal/members');
}

export async function addPlan(fd: FormData) {
  const u = await me('plans');
  await q(`INSERT INTO membership_plans(tenant_id,name,duration_days,price,tax_pct,joining_fee) VALUES($1,$2,$3,$4,$5,$6)`,
    [u.tenant_id, String(fd.get('name')), Number(fd.get('duration_days')), Number(fd.get('price')), Number(fd.get('tax_pct') || 0), Number(fd.get('joining_fee') || 0)]);
  await audit({ tenantId: u.tenant_id, actor: u, action: 'plan.created', entity: 'membership_plans', after: { name: String(fd.get('name')) } });
  revalidatePath('/portal/plans');
}

export async function archivePlan(fd: FormData) {
  const u = await me('plans');
  await q('UPDATE membership_plans SET active=false WHERE id=$1 AND tenant_id=$2', [String(fd.get('plan_id')), u.tenant_id]);
  revalidatePath('/portal/plans');
}


// Creates the subscription + GST invoice inside an existing transaction.
// Idempotent: a reused idem key (double-click, retry, back-button resubmit) is a no-op.
// Legit back-to-back renewals always render a fresh key, so they still work.
async function createSubscriptionWithInvoice(c: any, u: any, memberId: string, planId: string, start: string, idem?: string) {
  if (idem) {
    const d = await c.query('INSERT INTO action_dedupe(tenant_id,dedupe_key) VALUES($1,$2) ON CONFLICT DO NOTHING RETURNING dedupe_key', [u.tenant_id, idem]);
    if (!d.rowCount) return;
  }
  const m = (await c.query('SELECT * FROM members WHERE id=$1 AND tenant_id=$2 FOR UPDATE', [memberId, u.tenant_id])).rows[0];
  if (!m) throw new Error('Member not found');
  const p = (await c.query('SELECT * FROM membership_plans WHERE id=$1 AND tenant_id=$2 AND active', [planId, u.tenant_id])).rows[0];
  if (!p) throw new Error('Plan not found');
  const ends = await c.query(`SELECT ($1::date + $2::int) AS e`, [start, p.duration_days]);
  const sub = (await c.query(`INSERT INTO member_subscriptions(tenant_id,member_id,plan_id,plan_snapshot,status,starts_on,ends_on)
    VALUES($1,$2,$3,$4,'pending_payment',$5,$6) RETURNING id`,
    [u.tenant_id, memberId, planId, JSON.stringify({ name: p.name, price: p.price, duration_days: p.duration_days, tax_pct: p.tax_pct, joining_fee: p.joining_fee }), start, ends.rows[0].e])).rows[0];
  await c.query('INSERT INTO subscription_events(subscription_id,tenant_id,kind,actor_id) VALUES($1,$2,$3,$4)', [sub.id, u.tenant_id, 'created', u.id]);
  // invoice with sequential tenant number
  const yr = new Date().getMonth() >= 3 ? `${String(new Date().getFullYear()).slice(2)}${String(new Date().getFullYear() + 1).slice(2)}` : `${String(new Date().getFullYear() - 1).slice(2)}${String(new Date().getFullYear()).slice(2)}`;
  const tslug = (await c.query('SELECT slug FROM tenants WHERE id=$1', [u.tenant_id])).rows[0].slug;
  const prefix = tslug.split('-').map((w: string) => w[0]).join('').toUpperCase() + '-' + yr + '-';
  const cnt = (await c.query('SELECT count(*)::int AS c FROM invoices WHERE tenant_id=$1', [u.tenant_id])).rows[0].c;
  const sub_total = Number(p.price) + Number(p.joining_fee || 0);
  const tax = Math.round(Number(p.price) * Number(p.tax_pct) / 100 * 100) / 100;
  const inv = (await c.query(`INSERT INTO invoices(tenant_id,invoice_number,member_id,subscription_id,status,subtotal,tax,total,due_on)
    VALUES($1,$2,$3,$4,'open',$5,$6,$7,current_date+10) RETURNING id`,
    [u.tenant_id, prefix + (101 + cnt), memberId, sub.id, sub_total, tax, sub_total + tax])).rows[0];
  await c.query(`INSERT INTO invoice_lines(invoice_id,description,qty,unit_price,tax_pct,amount) VALUES($1,$2,1,$3,$4,$3),($1,'Joining fee',1,$5,0,$5)`,
    [inv.id, p.name + ' membership', p.price, p.tax_pct, p.joining_fee || 0]);
  await audit({ tenantId: u.tenant_id, actor: u, action: 'subscription.created', entity: 'member_subscriptions', entityId: sub.id, after: { member: m.full_name, plan: p.name } });
}

export async function assignSubscription(fd: FormData) {
  const u = await me('subscriptions');
  const memberId = String(fd.get('member_id')); const planId = String(fd.get('plan_id'));
  const start = String(fd.get('starts_on')) || new Date().toISOString().slice(0, 10);
  const idem = String(fd.get('idem') || '');
  await tx(async (c) => { await createSubscriptionWithInvoice(c, u, memberId, planId, start, idem); });
  revalidatePath('/portal/members'); revalidatePath('/portal/invoices'); revalidatePath('/portal');
}


export async function renewSubscription(fd: FormData) {
  const u = await me('subscriptions');
  const memberId = String(fd.get('member_id'));
  const idem = String(fd.get('idem') || '');
  await tx(async (c) => {
    const mm = (await c.query('SELECT id FROM members WHERE id=$1 AND tenant_id=$2 FOR UPDATE', [memberId, u.tenant_id])).rows[0];
    if (!mm) throw new Error('Member not found');
    const last = (await c.query('SELECT plan_id, ends_on FROM member_subscriptions WHERE member_id=$1 AND tenant_id=$2 ORDER BY ends_on DESC LIMIT 1', [memberId, u.tenant_id])).rows[0];
    if (!last || !last.plan_id) throw new Error('No renewable plan found for this member');
    const exp = new Date(last.ends_on); const today = new Date(); today.setHours(0,0,0,0);
    const start = (exp >= today ? new Date(exp.getTime() + 86400000) : today).toISOString().slice(0, 10);
    await createSubscriptionWithInvoice(c, u, memberId, last.plan_id, start, idem);
  });
  revalidatePath('/portal/members'); revalidatePath('/portal/invoices'); revalidatePath('/portal');
}

async function recordPaymentTx(c: any, u: any, invoiceId: string, amount: number, method: string, idem: string) {
    const inv = (await c.query('SELECT * FROM invoices WHERE id=$1 AND tenant_id=$2 FOR UPDATE', [invoiceId, u.tenant_id])).rows[0];
    if (!inv) throw new Error('Invoice not found');
    const dup = await c.query('SELECT id FROM payments WHERE tenant_id=$1 AND idempotency_key=$2', [u.tenant_id, idem]);
    if (dup.rowCount) return;
    const pay = (await c.query(`INSERT INTO payments(tenant_id,member_id,method,amount,status,recorded_by,idempotency_key) VALUES($1,$2,$3,$4,'succeeded',$5,$6) RETURNING id`,
      [u.tenant_id, inv.member_id, method, amount, u.id, idem])).rows[0];
    await c.query('INSERT INTO payment_allocations(payment_id,invoice_id,amount) VALUES($1,$2,$3)', [pay.id, invoiceId, amount]);
    const newPaid = Math.round((Number(inv.amount_paid) + amount) * 100) / 100;
    const status = newPaid >= Number(inv.total) ? 'paid' : 'partial';
    await c.query('UPDATE invoices SET amount_paid=$1, status=$2 WHERE id=$3', [newPaid, status, invoiceId]);
    if (status === 'paid' && inv.subscription_id) {
      await c.query(`UPDATE member_subscriptions SET status='active' WHERE id=$1 AND status='pending_payment'`, [inv.subscription_id]);
      await c.query('INSERT INTO subscription_events(subscription_id,tenant_id,kind,actor_id) VALUES($1,$2,$3,$4)', [inv.subscription_id, u.tenant_id, 'activated', u.id]);
    }
    await c.query(`INSERT INTO notifications(tenant_id,user_id,title,body) SELECT tenant_id,user_id,'Payment received',$1 FROM members WHERE id=$2 AND user_id IS NOT NULL`,
      [`Payment of Rs ${amount} recorded for invoice ${inv.invoice_number}.`, inv.member_id]);
    await audit({ tenantId: u.tenant_id, actor: u, action: 'payment.recorded', entity: 'payments', entityId: pay.id, after: { invoice: inv.invoice_number, amount, method } });
}

export async function recordPayment(fd: FormData) {
  const u = await me('payments.record');
  const invoiceId = String(fd.get('invoice_id'));
  const amount = Number(fd.get('amount'));
  const method = String(fd.get('method'));
  const idem = String(fd.get('idempotency_key') || crypto.randomBytes(8).toString('hex'));
  if (!(amount > 0)) throw new Error('Amount must be positive');
  await tx(async (c) => { await recordPaymentTx(c, u, invoiceId, amount, method, idem); });
  revalidatePath('/portal/invoices'); revalidatePath('/portal/invoices/' + invoiceId); revalidatePath('/portal');
}

// Guided flow: new member + plan + payment in one submit. Lands on the
// invoice (receipt) with a welcome banner.
export async function joinAndPay(fd: FormData) {
  const u = await me('members');
  const name = String(fd.get('full_name') || '').trim();
  if (!name) throw new Error('Name required');
  const lim = await memberLimitStatus(u.tenant_id);
  if (lim.reached) redirect('/portal/members?notice=limit&plan=' + encodeURIComponent(lim.plan) + '&n=' + lim.limit);
  const planId = String(fd.get('plan_id'));
  const start = String(fd.get('starts_on')) || new Date().toISOString().slice(0, 10);
  const method = String(fd.get('method') || 'cash');
  const amount = Number(fd.get('amount') || 0);
  const idem = String(fd.get('idem') || '');
  let memberId = '', invoiceId = '';
  await tx(async (c) => {
    if (idem) {
      const d = await c.query('INSERT INTO action_dedupe(tenant_id,dedupe_key) VALUES($1,$2) ON CONFLICT DO NOTHING RETURNING dedupe_key', [u.tenant_id, idem]);
      if (!d.rowCount) return;
    }
    const n = await c.query('SELECT count(*)::int AS c FROM members WHERE tenant_id=$1', [u.tenant_id]);
    const num = 'M' + (1001 + n.rows[0].c);
    const r = await c.query(`INSERT INTO members(tenant_id,member_number,full_name,phone,email,branch_id) VALUES($1,$2,$3,$4,$5,$6) RETURNING id`,
      [u.tenant_id, num, name, String(fd.get('phone') || ''), String(fd.get('email') || ''), u.branch_id]);
    memberId = r.rows[0].id;
    await c.query('INSERT INTO attendance_credentials(tenant_id,member_id,token) VALUES($1,$2,$3)', [u.tenant_id, memberId, crypto.randomBytes(16).toString('hex')]);
    await audit({ tenantId: u.tenant_id, actor: u, action: 'member.created', entity: 'members', entityId: memberId, after: { name, num } });
    await createSubscriptionWithInvoice(c, u, memberId, planId, start);
    invoiceId = (await c.query('SELECT id FROM invoices WHERE member_id=$1 ORDER BY created_at DESC LIMIT 1', [memberId])).rows[0].id;
    if (amount > 0) await recordPaymentTx(c, u, invoiceId, amount, method, idem ? 'join-' + idem : crypto.randomBytes(8).toString('hex'));
  });
  if (!memberId) redirect('/portal/members');
  revalidatePath('/portal/members'); revalidatePath('/portal/invoices'); revalidatePath('/portal');
  redirect('/portal/invoices/' + invoiceId + '?welcome=1');
}

// Guided flow: renew + collect in one submit.
export async function renewAndPay(fd: FormData) {
  const u = await me('subscriptions');
  const memberId = String(fd.get('member_id'));
  const planId = String(fd.get('plan_id') || '');
  const method = String(fd.get('method') || 'cash');
  const amount = Number(fd.get('amount') || 0);
  const idem = String(fd.get('idem') || '');
  let invoiceId = '';
  await tx(async (c) => {
    if (idem) {
      const d = await c.query('INSERT INTO action_dedupe(tenant_id,dedupe_key) VALUES($1,$2) ON CONFLICT DO NOTHING RETURNING dedupe_key', [u.tenant_id, idem]);
      if (!d.rowCount) return;
    }
    const mm = (await c.query('SELECT id FROM members WHERE id=$1 AND tenant_id=$2 FOR UPDATE', [memberId, u.tenant_id])).rows[0];
    if (!mm) throw new Error('Member not found');
    const last = (await c.query('SELECT plan_id, ends_on FROM member_subscriptions WHERE member_id=$1 AND tenant_id=$2 ORDER BY ends_on DESC LIMIT 1', [memberId, u.tenant_id])).rows[0];
    const usePlan = planId || last?.plan_id;
    if (!usePlan) throw new Error('No renewable plan found for this member');
    const exp = last ? new Date(last.ends_on) : new Date(); const today = new Date(); today.setHours(0,0,0,0);
    const start = (last && exp >= today ? new Date(exp.getTime() + 86400000) : today).toISOString().slice(0, 10);
    await createSubscriptionWithInvoice(c, u, memberId, usePlan, start);
    invoiceId = (await c.query('SELECT id FROM invoices WHERE member_id=$1 ORDER BY created_at DESC LIMIT 1', [memberId])).rows[0].id;
    if (amount > 0) await recordPaymentTx(c, u, invoiceId, amount, method, idem ? 'renew-' + idem : crypto.randomBytes(8).toString('hex'));
  });
  if (!invoiceId) redirect('/portal/members');
  revalidatePath('/portal/members'); revalidatePath('/portal/invoices'); revalidatePath('/portal');
  redirect('/portal/invoices/' + invoiceId + '?renewed=1');
}

export async function checkIn(fd: FormData) {
  const u = await me('attendance');
  const next = String(fd.get('next') || '/portal/attendance');
  const token = String(fd.get('token') || '').trim();
  const { result, msg } = await doCheckIn(u.tenant_id, u, token, String(fd.get('source') || 'qr'));
  await audit({ tenantId: u.tenant_id, actor: u, action: 'attendance.check_in', entity: 'attendance_events', after: { token: token.slice(0, 8) + '...', result } });
  redirect(`${next}?result=${result}&msg=${encodeURIComponent(msg)}`);
}

// Manual check-in from the member picker. Active membership checks in right
// away; without one the request goes to the owner/manager approval queue.
export async function manualCheckIn(fd: FormData) {
  const u = await me('attendance');
  const next = String(fd.get('next') || '/portal/attendance');
  const memberId = String(fd.get('member_id') || '');
  const note = String(fd.get('note') || '').trim();
  const m = (await q(`SELECT id, full_name FROM members WHERE id=$1 AND tenant_id=$2`, [memberId, u.tenant_id])).rows[0];
  if (!m) redirect(next + '?result=denied_expired&msg=' + encodeURIComponent('Member not found.'));
  const sub = (await q(`SELECT id FROM member_subscriptions WHERE member_id=$1 AND tenant_id=$2 AND status='active' AND current_date BETWEEN starts_on AND ends_on LIMIT 1`, [memberId, u.tenant_id])).rows[0];
  if (sub) {
    const recent = await q(`SELECT id FROM attendance_events WHERE member_id=$1 AND kind='check_in' AND result='ok' AND at > now() - interval '4 hours'`, [memberId]);
    if (recent.rowCount > 0) redirect(`${next}?result=denied_duplicate&msg=${encodeURIComponent('Already checked in within 4 hours.')}`);
    await q('INSERT INTO attendance_events(tenant_id,member_id,branch_id,kind,source,result,actor_id) VALUES($1,$2,$3,$4,$5,$6,$7)',
      [u.tenant_id, memberId, u.branch_id, 'check_in', 'manual', 'ok', u.id]);
    await audit({ tenantId: u.tenant_id, actor: u, action: 'attendance.manual_check_in', entity: 'attendance_events', after: { member: m.full_name } });
    redirect(`${next}?result=ok&msg=${encodeURIComponent('Welcome, ' + m.full_name + '!')}`);
  }
  const dup = await q(`SELECT id FROM checkin_requests WHERE member_id=$1 AND tenant_id=$2 AND status='pending'`, [memberId, u.tenant_id]);
  if (dup.rowCount === 0) {
    await q('INSERT INTO checkin_requests(tenant_id,member_id,branch_id,note,requested_by) VALUES($1,$2,$3,$4,$5)',
      [u.tenant_id, memberId, u.branch_id, note || 'No active membership', u.id]);
  }
  await audit({ tenantId: u.tenant_id, actor: u, action: 'attendance.checkin_requested', entity: 'checkin_requests', after: { member: m.full_name } });
  redirect(`${next}?result=pending&msg=${encodeURIComponent(m.full_name + ' has no active membership. Sent for owner approval.')}`);
}

// Owner/manager approves or denies a pending manual check-in request.
export async function decideCheckin(fd: FormData) {
  const next = String(fd.get('next') || '/portal/attendance');
  const u = await currentUser();
  if (!u || !u.tenant_id) redirect('/login');
  if (!(can(u, 'attendance') && ['gym_owner', 'gym_manager'].includes(u.role))) throw new Error('Owner or manager only');
  const id = String(fd.get('request_id'));
  const decision = String(fd.get('decision')) === 'approved' ? 'approved' : 'denied';
  const r = (await q(`SELECT cr.*, m.full_name FROM checkin_requests cr JOIN members m ON m.id=cr.member_id WHERE cr.id=$1 AND cr.tenant_id=$2 AND cr.status='pending'`, [id, u.tenant_id])).rows[0];
  if (r) {
    await q(`UPDATE checkin_requests SET status=$1, decided_by=$2, decided_at=now() WHERE id=$3`, [decision, u.id, id]);
    if (decision === 'approved') {
      const recent = await q(`SELECT id FROM attendance_events WHERE member_id=$1 AND kind='check_in' AND result='ok' AND at > now() - interval '4 hours'`, [r.member_id]);
      if (recent.rowCount === 0) {
        await q('INSERT INTO attendance_events(tenant_id,member_id,branch_id,kind,source,result,actor_id) VALUES($1,$2,$3,$4,$5,$6,$7)',
          [u.tenant_id, r.member_id, r.branch_id, 'check_in', 'manual_override', 'ok', u.id]);
      }
    }
    await audit({ tenantId: u.tenant_id, actor: u, action: 'attendance.checkin_' + decision, entity: 'checkin_requests', entityId: id, after: { member: r.full_name } });
  }
  revalidatePath('/portal/attendance'); revalidatePath('/portal/reception');
}

export async function freezeSubscription(fd: FormData) {
  const u = await me('subscriptions');
  const id = String(fd.get('subscription_id')); const reason = String(fd.get('reason') || '');
  await tx(async (c) => {
    await c.query(`UPDATE member_subscriptions SET status='frozen' WHERE id=$1 AND tenant_id=$2 AND status='active'`, [id, u.tenant_id]);
    await c.query('INSERT INTO freeze_records(subscription_id,tenant_id,from_date,reason) VALUES($1,$2,current_date,$3)', [id, u.tenant_id, reason]);
    await c.query('INSERT INTO subscription_events(subscription_id,tenant_id,kind,detail,actor_id) VALUES($1,$2,$3,$4,$5)', [id, u.tenant_id, 'frozen', JSON.stringify({ reason }), u.id]);
    await audit({ tenantId: u.tenant_id, actor: u, action: 'subscription.frozen', entity: 'member_subscriptions', entityId: id });
  });
  revalidatePath('/portal/members');
}

export async function unfreezeSubscription(fd: FormData) {
  const u = await me('subscriptions');
  const id = String(fd.get('subscription_id'));
  await tx(async (c) => {
    const fr = (await c.query('SELECT * FROM freeze_records WHERE subscription_id=$1 AND to_date IS NULL ORDER BY from_date DESC LIMIT 1 FOR UPDATE', [id])).rows[0];
    if (fr) {
      const days = (await c.query('SELECT current_date - from_date AS d FROM freeze_records WHERE id=$1', [fr.id])).rows[0].d;
      await c.query('UPDATE freeze_records SET to_date=current_date WHERE id=$1', [fr.id]);
      await c.query('UPDATE member_subscriptions SET status=$1, ends_on=ends_on + $2::int WHERE id=$3 AND tenant_id=$4', ['active', days, id, u.tenant_id]);
      await c.query('INSERT INTO subscription_events(subscription_id,tenant_id,kind,detail,actor_id) VALUES($1,$2,$3,$4,$5)', [id, u.tenant_id, 'unfrozen', JSON.stringify({ days_added: days }), u.id]);
      await audit({ tenantId: u.tenant_id, actor: u, action: 'subscription.unfrozen', entity: 'member_subscriptions', entityId: id, after: { days_added: days } });
    }
  });
  revalidatePath('/portal/members');
}

export async function addAnnouncement(fd: FormData) {
  const u = await me('announcements');
  await q('INSERT INTO announcements(tenant_id,title,body,created_by) VALUES($1,$2,$3,$4)', [u.tenant_id, String(fd.get('title')), String(fd.get('body')), u.id]);
  await q(`INSERT INTO notifications(tenant_id,user_id,title,body) SELECT tenant_id,user_id,$1,$2 FROM members WHERE tenant_id=$3 AND user_id IS NOT NULL AND status='active'`,
    [String(fd.get('title')), String(fd.get('body')), u.tenant_id]);
  await audit({ tenantId: u.tenant_id, actor: u, action: 'announcement.created', entity: 'announcements' });
  revalidatePath('/portal/settings');
}

export async function addClassSession(fd: FormData) {
  const u = await me('classes');
  if (!(await hasFeature(u.tenant_id, 'class_booking'))) throw new Error(`Class scheduling is included in the ${tierFor('class_booking')} plan and above.`);
  await q(`INSERT INTO class_sessions(tenant_id,class_type_id,branch_id,instructor_id,starts_at,ends_at,capacity) VALUES($1,$2,$3,NULLIF($7,'')::uuid,$4,$5,$6)`,
    [u.tenant_id, String(fd.get('class_type_id')), u.branch_id, String(fd.get('date')) + 'T' + String(fd.get('start')), String(fd.get('date')) + 'T' + String(fd.get('end')), Number(fd.get('capacity') || 20), String(fd.get('instructor_id') || '')]);
  revalidatePath('/portal/classes');
}

export async function createInvoice(fd: FormData) {
  const u = await me('payments.record');
  const memberId = String(fd.get('member_id'));
  const asDraft = String(fd.get('intent')) === 'draft';
  const issued = String(fd.get('issued_on')) || new Date().toISOString().slice(0, 10);
  const due = String(fd.get('due_on')) || issued;
  const discount = Math.max(0, Number(fd.get('discount') || 0));
  const notes = String(fd.get('notes') || '').slice(0, 1000);
  let lines: any[] = [];
  try { lines = JSON.parse(String(fd.get('lines') || '[]')); } catch { throw new Error('Invalid line items'); }
  lines = lines.filter((l) => String(l.description || '').trim() && Number(l.unit_price) >= 0 && Number(l.qty) > 0).slice(0, 50);
  if (!lines.length) throw new Error('Add at least one line item');
  let newId = '';
  await tx(async (c) => {
    const m = (await c.query('SELECT id FROM members WHERE id=$1 AND tenant_id=$2', [memberId, u.tenant_id])).rows[0];
    if (!m) throw new Error('Customer not found');
    let sub = 0, tax = 0;
    const rows = lines.map((l) => {
      const amt = Math.round(Number(l.qty) * Number(l.unit_price) * 100) / 100;
      const tp = Math.min(100, Math.max(0, Number(l.tax_pct || 0)));
      sub += amt; tax += Math.round(amt * tp) / 100;
      return { d: String(l.description).slice(0, 200), qty: Number(l.qty), up: Number(l.unit_price), tp, amt };
    });
    const disc = Math.min(discount, sub);
    // discount reduces taxable value proportionally
    const ratio = sub ? (sub - disc) / sub : 1;
    tax = Math.round(tax * ratio * 100) / 100;
    const total = Math.round((sub - disc + tax) * 100) / 100;
    const fy = new Date().getMonth() >= 3 ? `${String(new Date().getFullYear()).slice(2)}${String(new Date().getFullYear() + 1).slice(2)}` : `${String(new Date().getFullYear() - 1).slice(2)}${String(new Date().getFullYear()).slice(2)}`;
    const tslug = (await c.query('SELECT slug FROM tenants WHERE id=$1', [u.tenant_id])).rows[0].slug;
    const prefix = tslug.split('-').map((w: string) => w[0]).join('').toUpperCase() + '-' + fy + '-';
    const cnt = (await c.query('SELECT count(*)::int AS c FROM invoices WHERE tenant_id=$1', [u.tenant_id])).rows[0].c;
    const inv = (await c.query(`INSERT INTO invoices(tenant_id,invoice_number,member_id,status,subtotal,discount,tax,total,issued_on,due_on,notes,sent_at)
      VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12) RETURNING id`,
      [u.tenant_id, prefix + (101 + cnt), memberId, asDraft ? 'draft' : 'open', sub, disc, tax, total, issued, due, notes, asDraft ? null : new Date()])).rows[0];
    for (const r of rows) await c.query('INSERT INTO invoice_lines(invoice_id,description,qty,unit_price,tax_pct,amount) VALUES($1,$2,$3,$4,$5,$6)', [inv.id, r.d, r.qty, r.up, r.tp, r.amt]);
    await audit({ tenantId: u.tenant_id, actor: u, action: 'invoice.created', entity: 'invoices', entityId: inv.id, after: { total, draft: asDraft } });
    newId = inv.id;
  });
  revalidatePath('/portal/invoices');
  redirect('/portal/invoices/' + newId);
}

export async function sendInvoice(fd: FormData) {
  const u = await me('payments.record');
  const id = String(fd.get('invoice_id'));
  await q(`UPDATE invoices SET status=CASE WHEN status='draft' THEN 'open' ELSE status END, sent_at=now() WHERE id=$1 AND tenant_id=$2`, [id, u.tenant_id]);
  await audit({ tenantId: u.tenant_id, actor: u, action: 'invoice.sent', entity: 'invoices', entityId: id, after: {} });
  revalidatePath('/portal/invoices/' + id); revalidatePath('/portal/invoices');
}

export async function voidInvoice(fd: FormData) {
  const u = await me('payments.record');
  const id = String(fd.get('invoice_id'));
  await q(`UPDATE invoices SET status='void' WHERE id=$1 AND tenant_id=$2 AND amount_paid=0`, [id, u.tenant_id]);
  await audit({ tenantId: u.tenant_id, actor: u, action: 'invoice.voided', entity: 'invoices', entityId: id, after: {} });
  revalidatePath('/portal/invoices/' + id); revalidatePath('/portal/invoices');
}

export async function saveItem(fd: FormData) {
  const u = await me('payments.record');
  const id = String(fd.get('id') || '');
  const name = String(fd.get('name') || '').trim().slice(0, 120);
  if (!name) throw new Error('Item name is required');
  const desc = String(fd.get('description') || '').slice(0, 300);
  const unit = String(fd.get('unit') || 'nos').slice(0, 20);
  const rate = Math.max(0, Number(fd.get('rate') || 0));
  const tax = Math.min(100, Math.max(0, Number(fd.get('tax_pct') || 0)));
  const track = String(fd.get('track_stock')) === 'on';
  const stockQty = Math.max(0, Math.trunc(Number(fd.get('stock_qty') || 0)));
  const lowAt = Math.max(0, Math.trunc(Number(fd.get('low_stock_at') || 5)));
  if (id) {
    await q('UPDATE items SET name=$1,description=$2,unit=$3,rate=$4,tax_pct=$5,track_stock=$6,stock_qty=$7,low_stock_at=$8 WHERE id=$9 AND tenant_id=$10', [name, desc, unit, rate, tax, track, stockQty, lowAt, id, u.tenant_id]);
  } else {
    await q('INSERT INTO items(tenant_id,name,description,unit,rate,tax_pct,track_stock,stock_qty,low_stock_at) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9) ON CONFLICT (tenant_id,name) DO UPDATE SET description=$3,unit=$4,rate=$5,tax_pct=$6,track_stock=$7,stock_qty=$8,low_stock_at=$9,active=true', [u.tenant_id, name, desc, unit, rate, tax, track, stockQty, lowAt]);
  }
  await audit({ tenantId: u.tenant_id, actor: u, action: id ? 'item.updated' : 'item.created', entity: 'items', entityId: id || name, after: { name, rate, tax } });
  revalidatePath('/portal/items'); revalidatePath('/portal/invoices/new');
  redirect('/portal/items');
}

export async function toggleItem(fd: FormData) {
  const u = await me('payments.record');
  await q('UPDATE items SET active = NOT active WHERE id=$1 AND tenant_id=$2', [String(fd.get('id')), u.tenant_id]);
  revalidatePath('/portal/items'); revalidatePath('/portal/invoices/new');
}

export async function markBooking(fd: FormData) {
  const u = await me('classes');
  const status = ['attended', 'no_show', 'booked'].includes(String(fd.get('status'))) ? String(fd.get('status')) : 'booked';
  const sessionId = String(fd.get('session_id'));
  await q('UPDATE bookings SET status=$1 WHERE id=$2 AND tenant_id=$3', [status, String(fd.get('booking_id')), u.tenant_id]);
  revalidatePath('/portal/classes/' + sessionId);
}

export async function cancelSession(fd: FormData) {
  const u = await me('classes');
  const id = String(fd.get('session_id'));
  await tx(async (c) => {
    const s = (await c.query(`SELECT cs.starts_at, ct.name FROM class_sessions cs JOIN class_types ct ON ct.id=cs.class_type_id WHERE cs.id=$1 AND cs.tenant_id=$2`, [id, u.tenant_id])).rows[0];
    if (!s) throw new Error('Session not found');
    await c.query('UPDATE class_sessions SET cancelled=true WHERE id=$1', [id]);
    await c.query(`INSERT INTO notifications(tenant_id,user_id,title,body) SELECT b.tenant_id, m.user_id, 'Class cancelled', $2 FROM bookings b JOIN members m ON m.id=b.member_id WHERE b.class_session_id=$1 AND b.status IN ('booked','waitlisted') AND m.user_id IS NOT NULL`,
      [id, `${s.name} on ${new Date(s.starts_at).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })} was cancelled by the gym.`]);
    await c.query(`UPDATE bookings SET status='cancelled' WHERE class_session_id=$1 AND status IN ('booked','waitlisted')`, [id]);
    await audit({ tenantId: u.tenant_id, actor: u, action: 'class_session.cancelled', entity: 'class_sessions', entityId: id, after: {} });
  });
  revalidatePath('/portal/classes');
  redirect('/portal/classes');
}

export async function rescheduleSession(fd: FormData) {
  const u = await me('classes');
  const id = String(fd.get('session_id'));
  const date = String(fd.get('date')), start = String(fd.get('start')), end = String(fd.get('end'));
  if (!date || !start || !end) throw new Error('Date and times required');
  await tx(async (c) => {
    const r = await c.query(`UPDATE class_sessions SET starts_at=$1, ends_at=$2, capacity=$3 WHERE id=$4 AND tenant_id=$5 AND NOT cancelled RETURNING class_type_id`,
      [date + 'T' + start, date + 'T' + end, Math.max(1, Number(fd.get('capacity') || 20)), id, u.tenant_id]);
    if (!r.rowCount) throw new Error('Session not found');
    const name = (await c.query('SELECT name FROM class_types WHERE id=$1', [r.rows[0].class_type_id])).rows[0].name;
    await c.query(`INSERT INTO notifications(tenant_id,user_id,title,body) SELECT b.tenant_id, m.user_id, 'Class rescheduled', $2 FROM bookings b JOIN members m ON m.id=b.member_id WHERE b.class_session_id=$1 AND b.status='booked' AND m.user_id IS NOT NULL`,
      [id, `${name} moved to ${new Date(date + 'T' + start).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}. Your booking is kept.`]);
    await audit({ tenantId: u.tenant_id, actor: u, action: 'class_session.rescheduled', entity: 'class_sessions', entityId: id, after: { date, start, end } });
  });
  revalidatePath('/portal/classes'); revalidatePath('/portal/classes/' + id);
  redirect('/portal/classes/' + id);
}

// ---- Biometric devices (item 9)
export async function addDevice(fd: FormData) {
  const u = await me('settings');
  const name = String(fd.get('name') || '').trim();
  if (!name) throw new Error('Device name required');
  const key = 'fd_' + crypto.randomBytes(24).toString('hex');
  const hash = crypto.createHash('sha256').update(key).digest('hex');
  const r = await q(
    'INSERT INTO biometric_devices(tenant_id,branch_id,name,model,api_key_hash,api_key_prefix) VALUES($1,$2,$3,$4,$5,$6) RETURNING id',
    [u.tenant_id, u.branch_id, name, String(fd.get('model') || '').trim(), hash, key.slice(0, 10)]);
  await audit({ tenantId: u.tenant_id, actor: u, action: 'device.created', entity: 'biometric_devices', entityId: r.rows[0].id, after: { name } });
  redirect('/portal/devices?newkey=' + encodeURIComponent(key) + '&devicename=' + encodeURIComponent(name));
}

export async function toggleDevice(fd: FormData) {
  const u = await me('settings');
  const id = String(fd.get('device_id'));
  const to = String(fd.get('to')) === 'active' ? 'active' : 'disabled';
  await q('UPDATE biometric_devices SET status=$1 WHERE id=$2 AND tenant_id=$3', [to, id, u.tenant_id]);
  await audit({ tenantId: u.tenant_id, actor: u, action: 'device.' + to, entity: 'biometric_devices', entityId: id });
  revalidatePath('/portal/devices');
}

export async function addEnrolment(fd: FormData) {
  const u = await me('settings');
  const memberId = String(fd.get('member_id'));
  const deviceId = String(fd.get('device_id'));
  const devUserId = String(fd.get('device_user_id') || '').trim();
  if (!devUserId) throw new Error('Device user ID required');
  const okMember = await q('SELECT id FROM members WHERE id=$1 AND tenant_id=$2', [memberId, u.tenant_id]);
  const okDev = await q('SELECT id FROM biometric_devices WHERE id=$1 AND tenant_id=$2', [deviceId, u.tenant_id]);
  if (okMember.rowCount === 0 || okDev.rowCount === 0) throw new Error('Member or device not found');
  await q(`INSERT INTO member_biometric_enrolments(tenant_id,member_id,device_id,device_user_id) VALUES($1,$2,$3,$4)
    ON CONFLICT (device_id, device_user_id) DO UPDATE SET member_id=EXCLUDED.member_id`,
    [u.tenant_id, memberId, deviceId, devUserId]);
  await audit({ tenantId: u.tenant_id, actor: u, action: 'device.enrolment_saved', entity: 'member_biometric_enrolments', after: { memberId, deviceId, devUserId } });
  revalidatePath('/portal/devices');
}

export async function removeEnrolment(fd: FormData) {
  const u = await me('settings');
  const id = String(fd.get('enrolment_id'));
  await q('DELETE FROM member_biometric_enrolments WHERE id=$1 AND tenant_id=$2', [id, u.tenant_id]);
  await audit({ tenantId: u.tenant_id, actor: u, action: 'device.enrolment_removed', entity: 'member_biometric_enrolments', entityId: id });
  revalidatePath('/portal/devices');
}

export async function issueCreditNote(fd: FormData) {
  const u = await me('invoices');
  const invoiceId = String(fd.get('invoice_id'));
  const amount = Math.round(Number(fd.get('amount')) * 100) / 100;
  const reason = String(fd.get('reason') || '').slice(0, 200);
  if (!(amount > 0)) throw new Error('Amount must be positive');
  await tx(async (c) => {
    const inv = (await c.query('SELECT * FROM invoices WHERE id=$1 AND tenant_id=$2 FOR UPDATE', [invoiceId, u.tenant_id])).rows[0];
    if (!inv) throw new Error('Invoice not found');
    if (inv.status === 'void') throw new Error('Invoice is void');
    const refunded = Number((await c.query('SELECT coalesce(sum(amount),0) AS s FROM credit_notes WHERE invoice_id=$1', [invoiceId])).rows[0].s);
    const refundable = Math.round((Number(inv.amount_paid) - refunded) * 100) / 100;
    if (amount > refundable) throw new Error(`Only Rs ${refundable} is refundable on this invoice`);
    await c.query('INSERT INTO credit_notes(tenant_id,invoice_id,amount,reason) VALUES($1,$2,$3,$4)', [u.tenant_id, invoiceId, amount, reason || null]);
    // Mark affected payments refunded, newest first.
    let left = amount;
    const pays = (await c.query(`SELECT p.id, p.amount FROM payments p JOIN payment_allocations a ON a.payment_id=p.id
      WHERE a.invoice_id=$1 AND p.status='succeeded' ORDER BY p.created_at DESC`, [invoiceId])).rows;
    for (const p of pays) {
      if (left <= 0) break;
      await c.query('UPDATE payments SET status=$1 WHERE id=$2', [left >= Number(p.amount) ? 'refunded' : 'partially_refunded', p.id]);
      left -= Number(p.amount);
    }
    const newPaid = Math.round((Number(inv.amount_paid) - amount) * 100) / 100;
    const status = newPaid <= 0 ? 'open' : (newPaid < Number(inv.total) ? 'partial' : 'paid');
    await c.query('UPDATE invoices SET amount_paid=$1, status=$2 WHERE id=$3', [Math.max(0, newPaid), status, invoiceId]);
    await c.query(`INSERT INTO notifications(tenant_id,user_id,title,body) SELECT tenant_id,user_id,'Refund issued',$1 FROM members WHERE id=$2 AND user_id IS NOT NULL`,
      [`A refund of Rs ${amount} was issued against invoice ${inv.invoice_number}.`, inv.member_id]);
    await audit({ tenantId: u.tenant_id, actor: u, action: 'payment.refunded', entity: 'invoices', entityId: invoiceId, after: { invoice: inv.invoice_number, amount, reason } });
  });
  revalidatePath('/portal/invoices'); revalidatePath('/portal/invoices/' + invoiceId); revalidatePath('/portal/reports');
}

export async function cancelSubscription(fd: FormData) {
  const u = await me('subscriptions');
  const id = String(fd.get('subscription_id'));
  const reason = String(fd.get('reason') || '').slice(0, 200);
  await tx(async (c) => {
    const s = (await c.query(`UPDATE member_subscriptions SET status='cancelled'
      WHERE id=$1 AND tenant_id=$2 AND status IN ('active','frozen','pending_payment','draft') RETURNING id`, [id, u.tenant_id])).rows[0];
    if (!s) throw new Error('No cancellable membership found');
    await c.query('UPDATE freeze_records SET to_date=current_date WHERE subscription_id=$1 AND to_date IS NULL', [id]);
    await c.query('INSERT INTO subscription_events(subscription_id,tenant_id,kind,detail,actor_id) VALUES($1,$2,$3,$4,$5)', [id, u.tenant_id, 'cancelled', JSON.stringify({ reason }), u.id]);
    await c.query(`INSERT INTO notifications(tenant_id,user_id,title,body)
      SELECT s.tenant_id, m.user_id, 'Membership cancelled', 'Your membership was cancelled by the gym.' || CASE WHEN $2 <> '' THEN ' Reason: ' || $2 ELSE '' END
      FROM member_subscriptions s JOIN members m ON m.id=s.member_id WHERE s.id=$1 AND m.user_id IS NOT NULL`, [id, reason]);
    await audit({ tenantId: u.tenant_id, actor: u, action: 'subscription.cancelled', entity: 'member_subscriptions', entityId: id, after: { reason } });
  });
  revalidatePath('/portal/members'); revalidatePath('/portal/members/' + String(fd.get('member_id') || ''));
}

// ---- Item 6: trainers & staff ----
export async function addStaff(fd: FormData) {
  const u = await me('settings.view');
  const name = String(fd.get('full_name') || '').trim().slice(0, 120);
  const email = String(fd.get('email') || '').trim().toLowerCase().slice(0, 160);
  const role = String(fd.get('role') || '');
  if (!name || !email) throw new Error('Name and email are required');
  if (!['gym_manager', 'receptionist', 'accountant', 'trainer'].includes(role)) throw new Error('Invalid role');
  const pw = String(fd.get('password') || '').trim() || 'demo1234';
  await q('INSERT INTO users(tenant_id,full_name,email,phone,password_hash,role,branch_id) VALUES($1,$2,$3,$4,$5,$6,$7)',
    [u.tenant_id, name, email, String(fd.get('phone') || '').slice(0, 20), hashPassword(pw), role, u.branch_id]);
  await audit({ tenantId: u.tenant_id, actor: u, action: 'staff.created', entity: 'users', entityId: email, after: { name, role } });
  revalidatePath('/portal/settings');
}

export async function setStaffStatus(fd: FormData) {
  const u = await me('settings.view');
  const id = String(fd.get('user_id'));
  const status = String(fd.get('status')) === 'active' ? 'active' : 'suspended';
  await q(`UPDATE users SET status=$1 WHERE id=$2 AND tenant_id=$3 AND role NOT IN ('member','super_admin') AND id <> $4`, [status, id, u.tenant_id, u.id]);
  await audit({ tenantId: u.tenant_id, actor: u, action: 'staff.' + status, entity: 'users', entityId: id, after: {} });
  revalidatePath('/portal/settings');
}

export async function assignTrainer(fd: FormData) {
  const u = await me('trainers');
  const memberId = String(fd.get('member_id'));
  const trainerId = String(fd.get('trainer_id'));
  const note = String(fd.get('note') || '').slice(0, 200);
  await tx(async (c) => {
    const t = (await c.query(`SELECT id FROM users WHERE id=$1 AND tenant_id=$2 AND role='trainer' AND status='active'`, [trainerId, u.tenant_id])).rows[0];
    if (!t) throw new Error('Trainer not found');
    await c.query('UPDATE trainer_assignments SET active=false WHERE member_id=$1 AND tenant_id=$2 AND active', [memberId, u.tenant_id]);
    await c.query('INSERT INTO trainer_assignments(tenant_id,trainer_id,member_id,note) VALUES($1,$2,$3,$4)', [u.tenant_id, trainerId, memberId, note || null]);
    await c.query(`INSERT INTO notifications(tenant_id,user_id,title,body)
      SELECT m.tenant_id, m.user_id, 'Trainer assigned', 'Your trainer is ' || tr.full_name || '.'
      FROM members m JOIN users tr ON tr.id=$2 WHERE m.id=$1 AND m.user_id IS NOT NULL`, [memberId, trainerId]);
    await audit({ tenantId: u.tenant_id, actor: u, action: 'trainer.assigned', entity: 'members', entityId: memberId, after: { trainerId } });
  });
  revalidatePath('/portal/members/' + memberId); revalidatePath('/portal/trainers');
}

export async function addPtPackage(fd: FormData) {
  const u = await me('trainers');
  const name = String(fd.get('name') || '').trim().slice(0, 120);
  const sessions = Math.max(1, Math.min(500, Number(fd.get('sessions') || 0) | 0));
  const price = Math.max(0, Number(fd.get('price') || 0));
  const pct = Math.min(100, Math.max(0, Number(fd.get('commission_pct') || 10)));
  if (!name) throw new Error('Package name required');
  await q('INSERT INTO pt_packages(tenant_id,name,sessions,price,commission_pct) VALUES($1,$2,$3,$4,$5)', [u.tenant_id, name, sessions, price, pct]);
  await audit({ tenantId: u.tenant_id, actor: u, action: 'pt_package.created', entity: 'pt_packages', entityId: name, after: { sessions, price, pct } });
  revalidatePath('/portal/trainers');
}

export async function sellPtPackage(fd: FormData) {
  const u = await me('payments.record');
  const memberId = String(fd.get('member_id'));
  const packageId = String(fd.get('package_id'));
  const trainerId = String(fd.get('trainer_id') || '') || null;
  let newId = '';
  await tx(async (c) => {
    const pkg = (await c.query('SELECT * FROM pt_packages WHERE id=$1 AND tenant_id=$2 AND active', [packageId, u.tenant_id])).rows[0];
    if (!pkg) throw new Error('Package not found');
    const m = (await c.query('SELECT id FROM members WHERE id=$1 AND tenant_id=$2', [memberId, u.tenant_id])).rows[0];
    if (!m) throw new Error('Customer not found');
    const tax = Math.round(Number(pkg.price) * 18) / 100;
    const total = Math.round((Number(pkg.price) + tax) * 100) / 100;
    const fy = new Date().getMonth() >= 3 ? `${String(new Date().getFullYear()).slice(2)}${String(new Date().getFullYear() + 1).slice(2)}` : `${String(new Date().getFullYear() - 1).slice(2)}${String(new Date().getFullYear()).slice(2)}`;
    const tslug = (await c.query('SELECT slug FROM tenants WHERE id=$1', [u.tenant_id])).rows[0].slug;
    const prefix = tslug.split('-').map((w: string) => w[0]).join('').toUpperCase() + '-' + fy + '-';
    const cnt = (await c.query('SELECT count(*)::int AS c FROM invoices WHERE tenant_id=$1', [u.tenant_id])).rows[0].c;
    const inv = (await c.query(`INSERT INTO invoices(tenant_id,invoice_number,member_id,status,subtotal,discount,tax,total,issued_on,due_on,sent_at)
      VALUES($1,$2,$3,'open',$4,0,$5,$6,current_date,current_date,now()) RETURNING id`,
      [u.tenant_id, prefix + (101 + cnt), memberId, pkg.price, tax, total])).rows[0];
    await c.query('INSERT INTO invoice_lines(invoice_id,description,qty,unit_price,tax_pct,amount) VALUES($1,$2,1,$3,18,$4)',
      [inv.id, `Personal training: ${pkg.name} (${pkg.sessions} sessions)`, pkg.price, pkg.price]);
    await c.query(`INSERT INTO member_pt_packages(tenant_id,member_id,package_id,trainer_id,invoice_id,sessions_total) VALUES($1,$2,$3,$4,$5,$6)`,
      [u.tenant_id, memberId, packageId, trainerId, inv.id, pkg.sessions]);
    await audit({ tenantId: u.tenant_id, actor: u, action: 'pt_package.sold', entity: 'invoices', entityId: inv.id, after: { pkg: pkg.name, memberId } });
    newId = inv.id;
  });
  revalidatePath('/portal/members/' + memberId); revalidatePath('/portal/trainers');
  redirect('/portal/invoices/' + newId);
}

export async function usePtSession(fd: FormData) {
  const u = await me('workouts');
  const id = String(fd.get('mpp_id'));
  const note = String(fd.get('note') || '').slice(0, 200);
  await tx(async (c) => {
    const r = (await c.query(`UPDATE member_pt_packages SET sessions_used=sessions_used+1,
      status=CASE WHEN sessions_used+1 >= sessions_total THEN 'exhausted' ELSE status END
      WHERE id=$1 AND tenant_id=$2 AND status='active' AND sessions_used < sessions_total RETURNING sessions_used, sessions_total, member_id`, [id, u.tenant_id])).rows[0];
    if (!r) throw new Error('No active PT package with sessions left');
    await c.query('INSERT INTO pt_session_logs(tenant_id,member_pt_package_id,logged_by,note) VALUES($1,$2,$3,$4)', [u.tenant_id, id, u.id, note || null]);
    await c.query(`INSERT INTO notifications(tenant_id,user_id,title,body) SELECT tenant_id,user_id,'PT session logged',$2 FROM members WHERE id=$1 AND user_id IS NOT NULL`,
      [r.member_id, `Session ${r.sessions_used} of ${r.sessions_total} logged.${r.sessions_used >= r.sessions_total ? ' Package complete - renew at the front desk.' : ''}`]);
    await audit({ tenantId: u.tenant_id, actor: u, action: 'pt_session.logged', entity: 'member_pt_packages', entityId: id, after: { used: r.sessions_used } });
  });
  revalidatePath('/portal/trainers'); revalidatePath('/portal/my-members');
}

// ---- Item 8: expenses ----
export async function addExpense(fd: FormData) {
  const u = await me('reports');
  const category = String(fd.get('category') || 'general').slice(0, 40);
  const amount = Math.round(Number(fd.get('amount')) * 100) / 100;
  const note = String(fd.get('note') || '').slice(0, 200);
  const spentOn = String(fd.get('spent_on') || '') || null;
  if (!(amount > 0)) throw new Error('Amount must be positive');
  await q('INSERT INTO expenses(tenant_id,category,amount,note,spent_on,created_by) VALUES($1,$2,$3,$4,coalesce($5::date, current_date),$6)',
    [u.tenant_id, category, amount, note || null, spentOn, u.id]);
  await audit({ tenantId: u.tenant_id, actor: u, action: 'expense.created', entity: 'expenses', entityId: category, after: { amount } });
  revalidatePath('/portal/reports');
}

export async function openTicket(fd: FormData) {
  const u = await me('settings.view');
  const subject = String(fd.get('subject') || '').trim();
  const body = String(fd.get('body') || '').trim();
  if (!subject || !body) throw new Error('Subject and message required');
  await q('INSERT INTO support_tickets(tenant_id,subject,body,status) VALUES($1,$2,$3,$4)', [u.tenant_id, subject, body, 'open']);
  await audit({ tenantId: u.tenant_id, actor: u, action: 'support.ticket_opened', entity: 'support_tickets', after: { subject } });
  revalidatePath('/portal/settings');
}

// Counter sale from the Items library: builds a paid invoice and drops stock.
export async function posSale(fd: FormData) {
  const u = await me('payments.record');
  let cart: any[] = [];
  try { cart = JSON.parse(String(fd.get('cart') || '[]')); } catch { throw new Error('Invalid cart'); }
  cart = cart.filter((l) => l.item_id && Number(l.qty) > 0).slice(0, 50);
  if (!cart.length) throw new Error('Cart is empty');
  const method = ['cash', 'upi', 'card', 'bank'].includes(String(fd.get('method'))) ? String(fd.get('method')) : 'cash';
  const memberId = String(fd.get('member_id') || '');
  const discount = Math.max(0, Number(fd.get('discount') || 0));
  let newId = '';
  await tx(async (c) => {
    // walk-in counter customer when no member is chosen
    let mid = memberId;
    if (mid) {
      const m = (await c.query('SELECT id FROM members WHERE id=$1 AND tenant_id=$2', [mid, u.tenant_id])).rows[0];
      if (!m) throw new Error('Customer not found');
    } else {
      mid = (await c.query(`SELECT id FROM members WHERE tenant_id=$1 AND member_number='WALK-IN'`, [u.tenant_id])).rows[0]?.id;
      if (!mid) {
        mid = (await c.query(`INSERT INTO members(tenant_id,member_number,full_name) VALUES($1,'WALK-IN','Walk-in customer') RETURNING id`, [u.tenant_id])).rows[0].id;
      }
    }
    const ids = cart.map((l) => String(l.item_id));
    const items = (await c.query('SELECT * FROM items WHERE tenant_id=$1 AND id = ANY($2) AND active FOR UPDATE', [u.tenant_id, ids])).rows;
    if (items.length !== ids.length) throw new Error('An item in the cart is not available');
    let sub = 0, tax = 0;
    const rows = items.map((it: any) => {
      const l = cart.find((x) => String(x.item_id) === it.id);
      const qty = Math.min(999, Math.floor(Number(l.qty)));
      if (it.track_stock && qty > it.stock_qty) throw new Error(`${it.name}: only ${it.stock_qty} in stock`);
      const amt = Math.round(qty * Number(it.rate) * 100) / 100;
      const tp = Math.min(100, Math.max(0, Number(it.tax_pct || 0)));
      sub += amt; tax += Math.round(amt * tp) / 100;
      return { it, qty, tp, amt };
    });
    const disc = Math.min(discount, sub);
    const ratio = sub ? (sub - disc) / sub : 1;
    tax = Math.round(tax * ratio * 100) / 100;
    const total = Math.round((sub - disc + tax) * 100) / 100;
    const fy = new Date().getMonth() >= 3 ? `${String(new Date().getFullYear()).slice(2)}${String(new Date().getFullYear() + 1).slice(2)}` : `${String(new Date().getFullYear() - 1).slice(2)}${String(new Date().getFullYear()).slice(2)}`;
    const tslug = (await c.query('SELECT slug FROM tenants WHERE id=$1', [u.tenant_id])).rows[0].slug;
    const prefix = tslug.split('-').map((w: string) => w[0]).join('').toUpperCase() + '-' + fy + '-';
    const cnt = (await c.query('SELECT count(*)::int AS c FROM invoices WHERE tenant_id=$1', [u.tenant_id])).rows[0].c;
    const inv = (await c.query(`INSERT INTO invoices(tenant_id,invoice_number,member_id,status,subtotal,discount,tax,total,issued_on,due_on,notes,sent_at,amount_paid)
      VALUES($1,$2,$3,'paid',$4,$5,$6,$7,current_date,current_date,'Counter sale',now(),$7) RETURNING id`,
      [u.tenant_id, prefix + (101 + cnt), mid, sub, disc, tax, total])).rows[0];
    for (const r of rows) {
      await c.query('INSERT INTO invoice_lines(invoice_id,description,qty,unit_price,tax_pct,amount) VALUES($1,$2,$3,$4,$5,$6)', [inv.id, r.it.name, r.qty, r.it.rate, r.tp, r.amt]);
      if (r.it.track_stock) {
        await c.query('UPDATE items SET stock_qty = stock_qty - $1 WHERE id=$2', [r.qty, r.it.id]);
        await c.query(`INSERT INTO stock_moves(tenant_id,item_id,delta,reason,ref,actor_id) VALUES($1,$2,$3,'sale',$4,$5)`, [u.tenant_id, r.it.id, -r.qty, inv.id, u.id]);
      }
    }
    const idem = crypto.randomBytes(8).toString('hex');
    const pay = (await c.query(`INSERT INTO payments(tenant_id,member_id,method,amount,status,recorded_by,idempotency_key) VALUES($1,$2,$3,$4,'succeeded',$5,$6) RETURNING id`,
      [u.tenant_id, mid, method, total, u.id, idem])).rows[0];
    await c.query('INSERT INTO payment_allocations(payment_id,invoice_id,amount) VALUES($1,$2,$3)', [pay.id, inv.id, total]);
    await audit({ tenantId: u.tenant_id, actor: u, action: 'pos.sale', entity: 'invoices', entityId: inv.id, after: { total, method, lines: rows.length } });
    newId = inv.id;
  });
  revalidatePath('/portal/pos'); revalidatePath('/portal/items'); revalidatePath('/portal/invoices');
  redirect('/portal/invoices/' + newId);
}

// Restock or correct an item's stock level.
export async function adjustStock(fd: FormData) {
  const u = await me('payments.record');
  const id = String(fd.get('item_id'));
  const delta = Math.trunc(Number(fd.get('delta') || 0));
  if (!delta) throw new Error('Enter a non-zero quantity');
  const it = (await q('SELECT id,name,track_stock FROM items WHERE id=$1 AND tenant_id=$2', [id, u.tenant_id])).rows[0];
  if (!it || !it.track_stock) throw new Error('Item not found');
  await q('UPDATE items SET stock_qty = GREATEST(0, stock_qty + $1) WHERE id=$2', [delta, id]);
  await q(`INSERT INTO stock_moves(tenant_id,item_id,delta,reason,actor_id) VALUES($1,$2,$3,$4,$5)`, [u.tenant_id, id, delta, delta > 0 ? 'restock' : 'adjust', u.id]);
  await audit({ tenantId: u.tenant_id, actor: u, action: 'stock.adjusted', entity: 'items', entityId: id, after: { item: it.name, delta } });
  revalidatePath('/portal/items'); revalidatePath('/portal/pos');
  redirect('/portal/items');
}
