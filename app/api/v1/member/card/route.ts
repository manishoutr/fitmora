import { NextResponse } from 'next/server';
import QRCode from 'qrcode';
import { q } from '../../../../../lib/db';
import { apiMember } from '../../../../../lib/memberApi';
export async function GET() {
  const ctx = await apiMember(); if ('error' in ctx) return ctx.error;
  const { member, tenant } = ctx;
  const cred = (await q('SELECT token FROM attendance_credentials WHERE member_id=$1 AND active', [member.id])).rows[0];
  const sub = (await q(`SELECT plan_snapshot, status, ends_on FROM member_subscriptions WHERE member_id=$1 ORDER BY created_at DESC LIMIT 1`, [member.id])).rows[0];
  if (!cred) return NextResponse.json({ error: 'no credential' }, { status: 404 });
  const qr = await QRCode.toDataURL(cred.token, { margin: 1, width: 320, color: { dark: '#111111', light: '#ffffff' } });
  return NextResponse.json({
    gym: tenant.display_name, name: member.full_name, number: member.member_number,
    plan: sub?.plan_snapshot?.name || null, status: sub?.status || 'none', ends_on: sub?.ends_on || null, qr,
  });
}
