import { NextResponse } from 'next/server';
import { q, tx } from '../../../../../../lib/db';
import { hasFeature } from '../../../../../../lib/entitlements';
import { apiMember } from '../../../../../../lib/memberApi';
export async function POST(req: Request) {
  const ctx = await apiMember(); if ('error' in ctx) return ctx.error;
  if (!(await hasFeature(ctx.member.tenant_id, 'class_booking'))) return NextResponse.json({ error: 'not_in_plan' }, { status: 403 });
  const { class_session_id } = await req.json().catch(() => ({}));
  if (!class_session_id) return NextResponse.json({ error: 'class_session_id required' }, { status: 400 });
  try {
    const out = await tx(async (c) => {
      const s = (await c.query('SELECT * FROM class_sessions WHERE id=$1 AND tenant_id=$2 FOR UPDATE', [class_session_id, ctx.member.tenant_id])).rows[0];
      if (!s) throw new Error('not_found');
      const existing = (await c.query('SELECT status FROM bookings WHERE class_session_id=$1 AND member_id=$2', [class_session_id, ctx.member.id])).rows[0];
      if (existing?.status === 'booked') {
        await c.query(`UPDATE bookings SET status='cancelled' WHERE class_session_id=$1 AND member_id=$2`, [class_session_id, ctx.member.id]);
        return { status: 'cancelled' };
      }
      const cnt = (await c.query(`SELECT count(*)::int AS c FROM bookings WHERE class_session_id=$1 AND status='booked'`, [class_session_id])).rows[0].c;
      const status = cnt >= s.capacity ? 'waitlisted' : 'booked';
      if (existing) await c.query('UPDATE bookings SET status=$1 WHERE class_session_id=$2 AND member_id=$3', [status, class_session_id, ctx.member.id]);
      else await c.query('INSERT INTO bookings(tenant_id,class_session_id,member_id,status) VALUES($1,$2,$3,$4)', [ctx.member.tenant_id, class_session_id, ctx.member.id, status]);
      return { status };
    });
    return NextResponse.json(out);
  } catch (e: any) {
    return NextResponse.json({ error: e.message === 'not_found' ? 'class not found' : 'booking failed' }, { status: e.message === 'not_found' ? 404 : 500 });
  }
}
