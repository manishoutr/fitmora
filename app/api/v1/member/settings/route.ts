import { NextResponse } from 'next/server';
import { q } from '../../../../../lib/db';
import { apiMember } from '../../../../../lib/memberApi';
import { verifyPassword, hashPassword } from '../../../../../lib/auth';
import { cookies } from 'next/headers';

export async function GET() {
  const ctx = await apiMember(); if ('error' in ctx) return ctx.error;
  const { member, user, tenant } = ctx;
  return NextResponse.json({
    name: member.full_name,
    number: member.member_number,
    email: user.email || '',
    phone: member.phone || '',
    gym: tenant.display_name,
    version: '1.0 (local build)',
    deletion_requested: !!member.deletion_requested_at,
  });
}

// action=profile: update phone and email. action=password: change password.
export async function POST(req: Request) {
  const ctx = await apiMember(); if ('error' in ctx) return ctx.error;
  const { member, user } = ctx;
  let body: any = {};
  try { body = await req.json(); } catch { }
  if (body.action === 'profile') {
    const phone = String(body.phone || '').trim().slice(0, 20);
    const email = String(body.email || '').trim().toLowerCase().slice(0, 120);
    if (email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return NextResponse.json({ error: 'Enter a valid email.' }, { status: 400 });
    if (email && email !== user.email) {
      const clash = await q('SELECT id FROM users WHERE tenant_id=$1 AND lower(email)=$2 AND id<>$3', [user.tenant_id, email, user.id]);
      if (clash.rowCount > 0) return NextResponse.json({ error: 'That email is already in use at your gym.' }, { status: 400 });
    }
    await q('UPDATE members SET phone=$1 WHERE id=$2', [phone, member.id]);
    if (email) await q('UPDATE users SET email=$1 WHERE id=$2', [email, user.id]);
    return NextResponse.json({ ok: true });
  }
  if (body.action === 'password') {
    const cur = String(body.current || '');
    const next = String(body.next || '');
    if (!verifyPassword(cur, user.password_hash)) return NextResponse.json({ error: 'Current password is wrong.' }, { status: 400 });
    if (next.length < 8) return NextResponse.json({ error: 'New password needs at least 8 characters.' }, { status: 400 });
    await q('UPDATE users SET password_hash=$1 WHERE id=$2', [hashPassword(next), user.id]);
    // sign out other sessions of this user
    const tok = cookies().get(process.env.SESSION_COOKIE || 'fitmora_session')?.value;
    await q('UPDATE sessions SET revoked_at=now() WHERE user_id=$1 AND token<>$2 AND revoked_at IS NULL', [user.id, tok || '']);
    return NextResponse.json({ ok: true });
  }
  if (body.action === 'delete_request') {
    await q('UPDATE members SET deletion_requested_at=now() WHERE id=$1 AND deletion_requested_at IS NULL', [member.id]);
    await q(`INSERT INTO notifications(tenant_id,user_id,title,body) SELECT tenant_id,user_id,$1,$2 FROM users WHERE tenant_id=$3 AND role IN ('gym_owner','gym_manager')`,
      ['Account deletion requested', `${member.full_name} (${member.member_number}) asked to delete their account and data.`, user.tenant_id]);
    return NextResponse.json({ ok: true });
  }
  return NextResponse.json({ error: 'unknown action' }, { status: 400 });
}
