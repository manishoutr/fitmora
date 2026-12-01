import { NextResponse } from 'next/server';
import { q } from '../../../../../lib/db';
import { apiMember } from '../../../../../lib/memberApi';
export async function GET() {
  const ctx = await apiMember(); if ('error' in ctx) return ctx.error;
  const r = await q('SELECT id, title, body, read_at, created_at FROM notifications WHERE user_id=$1 ORDER BY created_at DESC LIMIT 30', [ctx.user.id]);
  return NextResponse.json({ notifications: r.rows });
}
export async function POST() {
  const ctx = await apiMember(); if ('error' in ctx) return ctx.error;
  await q('UPDATE notifications SET read_at=now() WHERE user_id=$1 AND read_at IS NULL', [ctx.user.id]);
  return NextResponse.json({ ok: true });
}
