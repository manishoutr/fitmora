import { NextResponse } from 'next/server';
import { q } from '../../../../../lib/db';
import { apiMember } from '../../../../../lib/memberApi';
export async function GET() {
  const ctx = await apiMember(); if ('error' in ctx) return ctx.error;
  const { member, tenant } = ctx; const T = member.tenant_id;
  const [sub, dues, workout, announcements, streak, upcoming, streakDays, classesMtd, unread] = await Promise.all([
    q(`SELECT s.*, s.plan_snapshot FROM member_subscriptions s WHERE s.member_id=$1 ORDER BY s.created_at DESC LIMIT 1`, [member.id]),
    q(`SELECT coalesce(sum(total-amount_paid),0) AS d FROM invoices WHERE member_id=$1 AND status IN ('open','partial')`, [member.id]),
    q(`SELECT wa.id, wt.name, wt.split FROM workout_assignments wa JOIN workout_templates wt ON wt.id=wa.template_id WHERE wa.member_id=$1 AND wa.active ORDER BY wa.starts_on DESC LIMIT 1`, [member.id]),
    q(`SELECT title, body, created_at FROM announcements WHERE tenant_id=$1 ORDER BY created_at DESC LIMIT 3`, [T]),
    q(`SELECT count(DISTINCT at::date) AS c FROM attendance_events WHERE member_id=$1 AND result='ok' AND at > now() - interval '30 days'`, [member.id]),
    q(`SELECT cs.id, ct.name, cs.starts_at, cs.capacity, (SELECT count(*) FROM bookings b WHERE b.class_session_id=cs.id AND b.status='booked') AS booked,
        (SELECT status FROM bookings b WHERE b.class_session_id=cs.id AND b.member_id=$1) AS my_status
       FROM class_sessions cs JOIN class_types ct ON ct.id=cs.class_type_id
       WHERE cs.tenant_id=$2 AND cs.starts_at > now() ORDER BY cs.starts_at LIMIT 5`, [member.id, T]),
    q(`WITH days AS (SELECT DISTINCT at::date AS d FROM attendance_events WHERE member_id=$1 AND result='ok'),
         grp AS (SELECT d, d - (row_number() OVER (ORDER BY d))::int AS g FROM days)
       SELECT coalesce((SELECT count(*) FROM grp WHERE g = (SELECT g FROM grp ORDER BY d DESC LIMIT 1)
         AND (SELECT max(d) FROM days) >= current_date - 1), 0) AS streak`, [member.id]),
    q(`SELECT count(*) AS c FROM bookings b JOIN class_sessions cs ON cs.id=b.class_session_id
       WHERE b.member_id=$1 AND b.status IN ('booked','attended') AND cs.starts_at >= date_trunc('month', now())`, [member.id]),
    q(`SELECT count(*) AS c FROM notifications WHERE user_id=$1 AND read_at IS NULL`, [ctx.user.id]),
  ]);
  const s = sub.rows[0] || null;
  return NextResponse.json({
    tenant: { name: tenant.display_name, slug: tenant.slug, primary_color: tenant.primary_color, accent_color: tenant.accent_color, splash_text: tenant.splash_text },
    member: { name: member.full_name, number: member.member_number },
    subscription: s ? { plan: s.plan_snapshot.name, status: s.status, starts_on: s.starts_on, ends_on: s.ends_on } : null,
    dues: Number(dues.rows[0].d),
    workout: workout.rows[0] || null,
    announcements: announcements.rows,
    checkins_30d: Number(streak.rows[0].c),
    streak_days: Number(streakDays.rows[0].streak),
    classes_mtd: Number(classesMtd.rows[0].c),
    unread: Number(unread.rows[0].c),
    classes: upcoming.rows,
  });
}
