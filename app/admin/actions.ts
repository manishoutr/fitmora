'use server';
import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { q, tx } from '../../lib/db';
import { currentUser, hashPassword } from '../../lib/auth';
import { audit } from '../../lib/audit';
import crypto from 'crypto';

async function requireAdmin() {
  const u = await currentUser();
  if (!u || u.role !== 'super_admin') redirect('/login');
  return u;
}

export async function createTenant(fd: FormData) {
  const me = await requireAdmin();
  const slug = String(fd.get('slug') || '').toLowerCase().replace(/[^a-z0-9-]/g, '-');
  const name = String(fd.get('name') || '').trim();
  const planId = String(fd.get('plan_id'));
  const ownerEmail = String(fd.get('owner_email') || '').toLowerCase();
  if (!slug || !name || !ownerEmail) throw new Error('Missing fields');
  await tx(async (c) => {
    const t = (await c.query('INSERT INTO tenants(slug,name,status) VALUES($1,$2,$3) RETURNING id', [slug, name, String(fd.get('status') || 'trial')])).rows[0];
    await c.query('INSERT INTO tenant_branding(tenant_id,display_name,primary_color,accent_color) VALUES($1,$2,$3,$4)',
      [t.id, name, String(fd.get('primary_color') || '#6C5CE7'), String(fd.get('accent_color') || '#00D1B2')]);
    await c.query('INSERT INTO branches(tenant_id,name) VALUES($1,$2)', [t.id, String(fd.get('branch') || 'Main Branch')]);
    await c.query(`INSERT INTO tenant_subscriptions(tenant_id,saas_plan_id,status,starts_on,ends_on) VALUES($1,$2,'active',current_date,current_date+365)`, [t.id, planId]);
    await c.query('INSERT INTO users(tenant_id,full_name,email,password_hash,role) VALUES($1,$2,$3,$4,$5)',
      [t.id, String(fd.get('owner_name') || 'Gym Owner'), ownerEmail, hashPassword(String(fd.get('owner_password') || crypto.randomBytes(4).toString('hex'))), 'gym_owner']);
    await audit({ tenantId: t.id, actor: me, action: 'tenant.created', entity: 'tenants', entityId: t.id, after: { slug, name } });
  });
  revalidatePath('/admin');
  redirect('/admin');
}

export async function setTenantStatus(fd: FormData) {
  const me = await requireAdmin();
  const id = String(fd.get('tenant_id')); const status = String(fd.get('status'));
  const before = (await q('SELECT status FROM tenants WHERE id=$1', [id])).rows[0];
  await q('UPDATE tenants SET status=$1 WHERE id=$2', [status, id]);
  await audit({ tenantId: id, actor: me, action: 'tenant.status_changed', entity: 'tenants', entityId: id, before, after: { status } });
  revalidatePath('/admin');
}

export async function updateLeadStatus(fd: FormData) {
  const me = await requireAdmin();
  const id = String(fd.get('lead_id')); const status = String(fd.get('status'));
  await q('UPDATE leads SET status=$1 WHERE id=$2', [status, id]);
  await audit({ actor: me, action: 'lead.status_changed', entity: 'leads', entityId: id, after: { status } });
  revalidatePath('/admin/leads');
}

export async function updateBranding(fd: FormData) {
  const me = await requireAdmin();
  const id = String(fd.get('tenant_id'));
  await q(`INSERT INTO tenant_branding(tenant_id,display_name,primary_color,accent_color,splash_text) VALUES($1,$2,$3,$4,$5)
    ON CONFLICT (tenant_id) DO UPDATE SET display_name=$2, primary_color=$3, accent_color=$4, splash_text=$5`,
    [id, String(fd.get('display_name')), String(fd.get('primary_color')), String(fd.get('accent_color')), String(fd.get('splash_text') || '')]);
  await audit({ tenantId: id, actor: me, action: 'tenant.branding_updated', entity: 'tenant_branding', entityId: id });
  revalidatePath('/admin/tenants');
}

const intOrNull = (v: FormDataEntryValue | null) => { const s = String(v ?? '').trim(); return s === '' ? null : Math.max(0, Math.floor(Number(s))); };

export async function savePlan(fd: FormData) {
  const me = await requireAdmin();
  const id = String(fd.get('plan_id'));
  const { FEATURE_CATALOG } = await import('../../lib/entitlements');
  const features: Record<string, boolean> = {};
  for (const f of FEATURE_CATALOG) if (fd.get('f_' + f.key)) features[f.key] = true;
  const name = String(fd.get('name') || '').trim();
  if (!name) throw new Error('Plan name required');
  const monthly = Math.max(0, Number(fd.get('monthly_price') || 0));
  const annual = Math.max(0, Number(fd.get('annual_price') || 0));
  const before = (await q('SELECT name, monthly_price, annual_price, member_limit, staff_limit, location_limit FROM saas_plans WHERE id=$1', [id])).rows[0];
  await q(`UPDATE saas_plans SET name=$1, tagline=$2, badge=$3, monthly_price=$4, annual_price=$5, member_limit=$6, staff_limit=$7, location_limit=$8, features=$9, active=$10 WHERE id=$11`,
    [name, String(fd.get('tagline') || ''), String(fd.get('badge') || ''), monthly, annual, intOrNull(fd.get('member_limit')), intOrNull(fd.get('staff_limit')), intOrNull(fd.get('location_limit')), JSON.stringify(features), !!fd.get('active'), id]);
  await audit({ actor: me, action: 'saas_plan.updated', entity: 'saas_plans', entityId: id, before, after: { name, monthly, annual } });
  revalidatePath('/admin/plans'); revalidatePath('/admin/subscriptions'); revalidatePath('/pricing');
}

export async function saveAddon(fd: FormData) {
  const me = await requireAdmin();
  const id = String(fd.get('addon_id'));
  const price = String(fd.get('price') || '').trim();
  await q('UPDATE saas_addons SET price=$1, active=$2 WHERE id=$3', [price === '' ? null : Math.max(0, Number(price)), !!fd.get('active'), id]);
  await audit({ actor: me, action: 'saas_addon.updated', entity: 'saas_addons', entityId: id, after: { price } });
  revalidatePath('/admin/plans');
}

export async function changeTenantPlan(fd: FormData) {
  const me = await requireAdmin();
  const tenantId = String(fd.get('tenant_id'));
  const planId = String(fd.get('plan_id'));
  const cycle = String(fd.get('billing_cycle')) === 'monthly' ? 'monthly' : 'annual';
  const before = (await q(`SELECT saas_plan_id, billing_cycle FROM tenant_subscriptions WHERE tenant_id=$1 AND status='active' ORDER BY ends_on DESC LIMIT 1`, [tenantId])).rows[0];
  await tx(async (c) => {
    const cur = (await c.query(`SELECT id FROM tenant_subscriptions WHERE tenant_id=$1 AND status='active' ORDER BY ends_on DESC LIMIT 1`, [tenantId])).rows[0];
    if (cur) await c.query('UPDATE tenant_subscriptions SET saas_plan_id=$1, billing_cycle=$2 WHERE id=$3', [planId, cycle, cur.id]);
    else await c.query(`INSERT INTO tenant_subscriptions(tenant_id,saas_plan_id,status,starts_on,ends_on,billing_cycle) VALUES($1,$2,'active',current_date,current_date + $3::int,$4)`, [tenantId, planId, cycle === 'monthly' ? 30 : 365, cycle]);
  });
  await audit({ tenantId, actor: me, action: 'tenant.plan_changed', entity: 'tenant_subscriptions', entityId: tenantId, before, after: { planId, cycle } });
  revalidatePath('/admin/subscriptions'); revalidatePath('/admin'); revalidatePath('/portal');
}

// ---- Item 10 remainder ----
export async function answerTicket(fd: FormData) {
  const me = await requireAdmin();
  const id = String(fd.get('ticket_id'));
  const reply = String(fd.get('reply') || '').slice(0, 1000);
  const status = String(fd.get('status')) === 'closed' ? 'closed' : 'answered';
  await q('UPDATE support_tickets SET reply=$1, status=$2, answered_at=now() WHERE id=$3', [reply, status, id]);
  await audit({ actor: me, action: 'support.' + status, entity: 'support_tickets', entityId: id, after: {} });
  revalidatePath('/admin/support');
}

export async function markSaasInvoicePaid(fd: FormData) {
  const me = await requireAdmin();
  const id = String(fd.get('invoice_id'));
  await q(`UPDATE saas_invoices SET status='paid' WHERE id=$1 AND status='open'`, [id]);
  await audit({ actor: me, action: 'saas_invoice.paid', entity: 'saas_invoices', entityId: id, after: {} });
  revalidatePath('/admin/billing');
}

// Generate this year's subscription invoice for one gym (annual plans) or the current month (monthly).
export async function generateSaasInvoice(fd: FormData) {
  const me = await requireAdmin();
  const tenantId = String(fd.get('tenant_id'));
  let invId = '';
  await tx(async (c) => {
    const sub = (await c.query(`SELECT s.id, s.tenant_id, s.billing_cycle, p.name, p.annual_price, p.monthly_price
      FROM tenant_subscriptions s JOIN saas_plans p ON p.id=s.saas_plan_id
      WHERE s.tenant_id=$1 AND s.status='active' ORDER BY s.starts_on DESC LIMIT 1`, [tenantId])).rows[0];
    if (!sub) throw new Error('No active subscription for this gym');
    const annual = sub.billing_cycle !== 'monthly';
    const amount = annual ? Number(sub.annual_price) : Number(sub.monthly_price);
    const tax = Math.round(amount * 18) / 100;
    const total = Math.round((amount + tax) * 100) / 100;
    const cnt = (await c.query('SELECT count(*)::int AS c FROM saas_invoices')).rows[0].c;
    const num = 'FTM-' + new Date().getFullYear() + '-' + String(1001 + cnt);
    const inv = (await c.query(`INSERT INTO saas_invoices(invoice_number,tenant_id,tenant_subscription_id,amount,tax,total,period_start,period_end)
      VALUES($1,$2,$3,$4,$5,$6,current_date,current_date + $7::int) RETURNING id`, [num, tenantId, sub.id, amount, tax, total, annual ? 365 : 30])).rows[0];
    invId = inv.id;
    await audit({ actor: me, action: 'saas_invoice.created', entity: 'saas_invoices', entityId: inv.id, after: { num, total } });
  });
  revalidatePath('/admin/billing');
}
