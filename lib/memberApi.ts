import { NextResponse } from 'next/server';
import { q } from './db';
import { currentUser } from './auth';

export async function apiMember() {
  const u = await currentUser();
  if (!u || u.role !== 'member' || !u.tenant_id)
    return { error: NextResponse.json({ error: 'unauthenticated' }, { status: 401 }) };
  const m = (await q('SELECT * FROM members WHERE user_id=$1 AND tenant_id=$2', [u.id, u.tenant_id])).rows[0];
  if (!m) return { error: NextResponse.json({ error: 'member profile not found' }, { status: 404 }) };
  const t = (await q(`SELECT t.slug, t.name, t.status, b.display_name, b.primary_color, b.accent_color, b.splash_text
    FROM tenants t LEFT JOIN tenant_branding b ON b.tenant_id=t.id WHERE t.id=$1`, [u.tenant_id])).rows[0];
  return { user: u, member: m, tenant: t };
}
