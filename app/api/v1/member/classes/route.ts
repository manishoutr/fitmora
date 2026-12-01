import { NextResponse } from 'next/server';
import { q } from '../../../../../lib/db';
import { hasFeature } from '../../../../../lib/entitlements';
import { apiMember } from '../../../../../lib/memberApi';
export async function GET() {
  const ctx = await apiMember(); if ('error' in ctx) return ctx.error;
  if (!(await hasFeature(ctx.member.tenant_id, 'class_booking'))) return NextResponse.json({ locked: true, feature: 'class_booking' });
  const r = await q(`SELECT cs.id, ct.name, cs.starts_at, cs.ends_at, cs.capacity, u.full_name AS instructor,
      (SELECT count(*) FROM bookings b WHERE b.class_session_id=cs.id AND b.status='booked') AS booked,
      (SELECT status FROM bookings b WHERE b.class_session_id=cs.id AND b.member_id=$1) AS my_status
    FROM class_sessions cs JOIN class_types ct ON ct.id=cs.class_type_id LEFT JOIN users u ON u.id=cs.instructor_id
    WHERE cs.tenant_id=$2 AND NOT cs.cancelled AND cs.starts_at > now() ORDER BY cs.starts_at LIMIT 20`, [ctx.member.id, ctx.member.tenant_id]);
  return NextResponse.json({ classes: r.rows });
}
