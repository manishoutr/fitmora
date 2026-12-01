import { NextResponse } from 'next/server';
import { q } from '../../../../../lib/db';
import { currentUser } from '../../../../../lib/auth';

// GDPR-style self-serve export: everything we hold about the signed-in member.
export async function GET() {
  const u = await currentUser();
  if (!u || u.role !== 'member') return NextResponse.json({ error: 'unauthenticated' }, { status: 401 });
  const m = (await q('SELECT id FROM members WHERE user_id=$1', [u.id])).rows[0];
  if (!m) return NextResponse.json({ error: 'member not found' }, { status: 404 });
  const [profile, subs, invoices, attendance, progress, bookings] = await Promise.all([
    q('SELECT id, member_number, full_name, phone, email, status, created_at FROM members WHERE id=$1', [m.id]),
    q(`SELECT s.status, s.starts_on, s.ends_on, p.name AS plan, p.price FROM member_subscriptions s JOIN membership_plans p ON p.id=s.plan_id WHERE s.member_id=$1 ORDER BY s.starts_on DESC`, [m.id]),
    q(`SELECT invoice_number, status, subtotal, tax, total, amount_paid, issued_on, due_on FROM invoices WHERE member_id=$1 ORDER BY issued_on DESC`, [m.id]),
    q(`SELECT kind, result, source, at FROM attendance_events WHERE member_id=$1 ORDER BY at DESC LIMIT 500`, [m.id]),
    q(`SELECT at, kind, value FROM member_metrics WHERE member_id=$1 ORDER BY at DESC LIMIT 500`).catch(() => ({ rows: [] as any[] })),
    q(`SELECT b.status, cs.starts_at, ct.name AS class FROM bookings b JOIN class_sessions cs ON cs.id=b.class_session_id JOIN class_types ct ON ct.id=cs.class_type_id WHERE b.member_id=$1 ORDER BY cs.starts_at DESC LIMIT 200`).catch(() => ({ rows: [] as any[] })),
  ]);
  const payload = { exported_at: new Date().toISOString(), profile: profile.rows[0], subscriptions: subs.rows, invoices: invoices.rows, attendance: attendance.rows, progress: progress.rows, bookings: bookings.rows };
  return new Response(JSON.stringify(payload, null, 2), {
    headers: { 'Content-Type': 'application/json', 'Content-Disposition': 'attachment; filename="my-data.json"' },
  });
}
