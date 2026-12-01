import { q } from '../../../lib/db';
import { currentUser, can } from '../../../lib/auth';
import { redirect } from 'next/navigation';
import Link from 'next/link';
import { fmtDate, fmtINR } from '../../../lib/tenant';
import { Pill, Stat } from '../../../lib/ui';
import { Ic } from '../../../lib/icons';
import { manualCheckIn, decideCheckin } from '../actions';
export const dynamic = 'force-dynamic';

export default async function Reception({ searchParams }: { searchParams: { q?: string } }) {
  const u = await currentUser(); if (!u?.tenant_id || u.role === 'member') redirect('/login');
  if (!can(u, 'attendance')) redirect('/portal');
  const T = u.tenant_id;
  const term = (searchParams.q || '').trim();
  const [today, feed, members, pending, classes, expiring] = await Promise.all([
    q(`SELECT count(*)::int AS c FROM attendance_events WHERE tenant_id=$1 AND kind='check_in' AND at::date=current_date AND result='ok'`, [T]),
    q(`SELECT c.id, c.result, c.source, c.at, m.full_name, m.member_number FROM attendance_events c JOIN members m ON m.id=c.member_id WHERE c.tenant_id=$1 AND c.kind='check_in' AND c.at::date=current_date ORDER BY c.at DESC LIMIT 8`, [T]),
    term
      ? q(`SELECT m.id, m.full_name, m.member_number, EXISTS(SELECT 1 FROM member_subscriptions s WHERE s.member_id=m.id AND s.status='active' AND s.ends_on>=current_date) AS has_active
           FROM members m WHERE m.tenant_id=$1 AND m.status='active' AND (m.full_name ILIKE $2 OR m.member_number ILIKE $2 OR m.phone ILIKE $2) ORDER BY m.full_name LIMIT 8`, [T, `%${term}%`])
      : Promise.resolve({ rows: [] as any[] }),
    q(`SELECT r.id, r.note, m.full_name, m.member_number, ru.full_name AS requested_by_name FROM checkin_requests r JOIN members m ON m.id=r.member_id LEFT JOIN users ru ON ru.id=r.requested_by WHERE r.tenant_id=$1 AND r.status='pending' ORDER BY r.created_at`, [T]),
    q(`SELECT cs.id, ct.name, cs.starts_at, u.full_name AS instructor,
        (SELECT count(*) FROM bookings b WHERE b.class_session_id=cs.id AND b.status IN ('booked','attended')) AS booked
       FROM class_sessions cs JOIN class_types ct ON ct.id=cs.class_type_id LEFT JOIN users u ON u.id=cs.instructor_id
       WHERE cs.tenant_id=$1 AND cs.starts_at::date=current_date AND cs.status='scheduled' ORDER BY cs.starts_at`, [T]).catch(() => ({ rows: [] as any[] })),
    q(`SELECT m.full_name, m.member_number, s.ends_on, p.name AS plan, p.price FROM member_subscriptions s JOIN members m ON m.id=s.member_id JOIN membership_plans p ON p.id=s.plan_id
       WHERE s.tenant_id=$1 AND s.status='active' AND s.ends_on BETWEEN current_date AND current_date+7 ORDER BY s.ends_on LIMIT 10`, [T]),
  ]);
  const approver = ['gym_owner', 'gym_manager'].includes(u.role);
  return (
    <>
      <div className="pagehead">
        <h1>Reception</h1>
        <span className="mut sm">{new Date().toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long' })} · {today.rows[0].c} checked in today</span>
      </div>
      <div className="grid c2" style={{ gridTemplateColumns: '1.2fr 1fr', alignItems: 'start' }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <div className="card">
            <h3 style={{ marginBottom: 4 }}>Member check-in</h3>
            <p className="sm mut">Search by name, number or phone, tap to check in. No active plan goes to the owner for approval.</p>
            <form className="row" style={{ marginTop: 12 }} action="/portal/reception">
              <input name="q" defaultValue={term} placeholder="Search member" style={{ fontSize: 16, padding: '13px 14px' }} />
              <button className="btn" style={{ padding: '13px 20px' }}><span className="row" style={{ gap: 6 }}><Ic n="search" s={16} />Find</span></button>
            </form>
            {term && members.rows.length === 0 && <p className="sm mut" style={{ marginTop: 12 }}>No active member matches "{term}".</p>}
            {members.rows.map((m: any) => (
              <div key={m.id} className="row" style={{ justifyContent: 'space-between', padding: '10px 0', borderBottom: '1px solid var(--line)' }}>
                <div><b>{m.full_name}</b> <span className="mut sm">{m.member_number}</span>{!m.has_active && <span className="badge" style={{ marginLeft: 8, color: 'var(--bad)' }}>no active plan</span>}</div>
                <form action={manualCheckIn}><input type="hidden" name="next" value="/portal/reception" /><input type="hidden" name="member_id" value={m.id} /><button className="btn" style={{ padding: '12px 22px' }} type="submit">Check in</button></form>
              </div>
            ))}
            <Link href="/portal/attendance" className="btn sec" style={{ marginTop: 14, display: 'block', textAlign: 'center', padding: 14 }}>
              <span className="row" style={{ gap: 8, justifyContent: 'center' }}><Ic n="scan" s={17} />Open camera scanner</span>
            </Link>
          </div>
          <div className="card">
            <h3 style={{ marginBottom: 10 }}>Today's classes</h3>
            {classes.rows.length === 0 && <p className="sm mut">No classes scheduled today.</p>}
            {classes.rows.map((c: any) => (
              <div key={c.id} className="row" style={{ justifyContent: 'space-between', padding: '10px 0', borderBottom: '1px solid var(--line)' }}>
                <div><b>{c.name}</b><div className="sm mut">{new Date(c.starts_at).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })} · {c.instructor || 'staff'}</div></div>
                <span className="badge">{c.booked} booked</span>
              </div>
            ))}
          </div>
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <div className="grid c2 keep2">
            <Stat v={today.rows[0].c} l="In today" />
            <Stat v={expiring.rows.length} l="Renewals ≤ 7 days" />
          </div>
          {pending.rows.length > 0 && (
            <div className="card">
              <h3 style={{ marginBottom: 8 }}>Pending approvals</h3>
              {pending.rows.map((r: any) => (
                <div key={r.id} style={{ padding: '10px 0', borderBottom: '1px solid var(--line)' }}>
                  <b className="sm">{r.full_name}</b> <span className="mut sm">{r.member_number}</span>
                  <div className="sm mut">{r.note || 'No active membership'}</div>
                  {approver ? (
                    <div className="row" style={{ gap: 8, marginTop: 8 }}>
                      <form action={decideCheckin}><input type="hidden" name="next" value="/portal/reception" /><input type="hidden" name="request_id" value={r.id} /><input type="hidden" name="decision" value="approved" /><button className="btn sm">Approve</button></form>
                      <form action={decideCheckin}><input type="hidden" name="next" value="/portal/reception" /><input type="hidden" name="request_id" value={r.id} /><input type="hidden" name="decision" value="denied" /><button className="btn sec sm">Deny</button></form>
                    </div>
                  ) : <div className="sm mut" style={{ marginTop: 6 }}>Waiting for owner or manager.</div>}
                </div>
              ))}
            </div>
          )}
          <div className="card">
            <h3 style={{ marginBottom: 10 }}>Live feed</h3>
            {feed.rows.length === 0 && <p className="sm mut">No check-ins yet today.</p>}
            {feed.rows.map((r: any) => (
              <div key={r.id} className="row" style={{ justifyContent: 'space-between', padding: '8px 0', borderBottom: '1px solid var(--line)' }}>
                <div><b className="sm">{r.full_name}</b> <span className="mut sm">{r.member_number}</span></div>
                <div className="row" style={{ gap: 8 }}><Pill s={r.result} /><span className="mut sm">{new Date(r.at).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}</span></div>
              </div>
            ))}
          </div>
          <div className="card">
            <h3 style={{ marginBottom: 10 }}>Renewals due this week</h3>
            {expiring.rows.length === 0 && <p className="sm mut">Nothing due in the next 7 days.</p>}
            {expiring.rows.map((r: any) => (
              <div key={r.member_number} className="row" style={{ justifyContent: 'space-between', padding: '8px 0', borderBottom: '1px solid var(--line)' }}>
                <div><b className="sm">{r.full_name}</b><div className="mut sm">{r.plan} · due {fmtDate(r.ends_on)}</div></div>
                <span className="sm" style={{ fontWeight: 700 }}>{fmtINR(r.price)}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </>
  );
}
