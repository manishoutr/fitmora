import { q } from '../../../lib/db';
import { currentUser, can } from '../../../lib/auth';
import { fmtDate } from '../../../lib/tenant';
import { redirect } from 'next/navigation';
import Link from 'next/link';
import { usePtSession } from '../actions';
export const dynamic = 'force-dynamic';

// Trainer's own view: assigned members and their PT balances.
export default async function MyMembers() {
  const u = await currentUser(); if (!u?.tenant_id) redirect('/login');
  if (!(u.role === 'trainer' || can(u, 'workouts'))) redirect('/portal');
  if (u.role !== 'trainer') redirect('/portal');
  const assigned = (await q(`SELECT m.id, m.full_name, m.member_number, m.phone, a.created_at AS assigned_on,
      (SELECT count(*)::int FROM attendance_events e WHERE e.member_id=m.id AND e.kind='check_in' AND e.result='ok' AND e.at > now() - interval '30 days') AS checkins_30d
    FROM trainer_assignments a JOIN members m ON m.id=a.member_id
    WHERE a.trainer_id=$1 AND a.tenant_id=$2 AND a.active ORDER BY m.full_name`, [u.id, u.tenant_id])).rows;
  const pts = (await q(`SELECT m.id, m.sessions_total, m.sessions_used, p.name AS package, mb.full_name AS member
    FROM member_pt_packages m JOIN pt_packages p ON p.id=m.package_id JOIN members mb ON mb.id=m.member_id
    WHERE m.trainer_id=$1 AND m.tenant_id=$2 AND m.status='active' ORDER BY mb.full_name`, [u.id, u.tenant_id])).rows;
  return (
    <>
      <div className="pagehead"><h1>My members</h1><span className="mut sm">Members assigned to you.</span></div>
      <div className="grid c2">
        <div className="card"><h3 style={{ marginBottom: 12 }}>Assigned members</h3>
          {assigned.length === 0 && <p className="sm mut">No members assigned yet. The front desk assigns members from their profile.</p>}
          {assigned.map((m: any) => (
            <div key={m.id} className="row" style={{ justifyContent: 'space-between', padding: '9px 0', borderBottom: '1px solid var(--line)' }}>
              <div><b className="sm">{m.full_name}</b><div className="sm mut">{m.member_number} · {m.checkins_30d} check-ins in 30 days</div></div>
              <span className="sm mut">since {fmtDate(m.assigned_on)}</span>
            </div>
          ))}
        </div>
        <div className="card"><h3 style={{ marginBottom: 12 }}>PT sessions to deliver</h3>
          {pts.length === 0 && <p className="sm mut">No active PT packages with you as trainer.</p>}
          {pts.map((m: any) => (
            <div key={m.id} className="row" style={{ justifyContent: 'space-between', padding: '9px 0', borderBottom: '1px solid var(--line)' }}>
              <div><b className="sm">{m.member}</b><div className="sm mut">{m.package} · {m.sessions_total - m.sessions_used} of {m.sessions_total} left</div></div>
              <form action={usePtSession}><input type="hidden" name="mpp_id" value={m.id} /><button className="btn sm" type="submit">Log session</button></form>
            </div>
          ))}
        </div>
      </div>
      <p className="sm mut" style={{ marginTop: 14 }}><Link href="/portal">Back to dashboard</Link></p>
    </>
  );
}
