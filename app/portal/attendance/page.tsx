import { q } from '../../../lib/db';
import { currentUser, can } from '../../../lib/auth';
import { Pill, Stat, Bars } from '../../../lib/ui';
import { redirect } from 'next/navigation';
import Link from 'next/link';
import { checkIn, manualCheckIn, decideCheckin } from '../actions';
import Scanner from './scanner';
export const dynamic = 'force-dynamic';

export default async function Attendance({ searchParams }: any) {
  const u = await currentUser(); if (!u?.tenant_id) redirect('/login');
  if (!can(u, 'attendance')) redirect('/portal');
  const T = u.tenant_id;
  const approver = ['gym_owner', 'gym_manager'].includes(u.role);
  const demo = process.env.FITMORA_DEMO === '1';
  const [today, wk, feed, creds, dayQ, members, pending, expiring, byDay, byHour] = await Promise.all([
    q(`SELECT count(*) AS c FROM attendance_events WHERE tenant_id=$1 AND kind='check_in' AND result='ok' AND at::date=current_date`, [T]),
    q(`SELECT count(*) AS c FROM attendance_events WHERE tenant_id=$1 AND kind='check_in' AND result='ok' AND at > now() - interval '7 days'`, [T]),
    q(`SELECT a.*, m.full_name, m.member_number FROM attendance_events a JOIN members m ON m.id=a.member_id WHERE a.tenant_id=$1 ORDER BY a.at DESC LIMIT 25`, [T]),
    demo ? q(`SELECT ac.token, m.full_name, m.member_number FROM attendance_credentials ac JOIN members m ON m.id=ac.member_id WHERE ac.tenant_id=$1 AND ac.active ORDER BY m.member_number LIMIT 8`, [T]) : Promise.resolve({ rows: [] }),
    q(`SELECT count(*) FILTER (WHERE result='ok') AS ok, count(*) FILTER (WHERE result<>'ok') AS denied FROM attendance_events WHERE tenant_id=$1 AND at::date=current_date`, [T]),
    q(`SELECT m.id, m.full_name, m.member_number,
        EXISTS(SELECT 1 FROM member_subscriptions s WHERE s.member_id=m.id AND s.status='active' AND current_date BETWEEN s.starts_on AND s.ends_on) AS has_active
       FROM members m WHERE m.tenant_id=$1 AND m.status='active' ORDER BY m.full_name`, [T]),
    q(`SELECT cr.*, m.full_name, m.member_number, u.full_name AS requested_by_name
       FROM checkin_requests cr JOIN members m ON m.id=cr.member_id LEFT JOIN users u ON u.id=cr.requested_by
       WHERE cr.tenant_id=$1 AND cr.status='pending' ORDER BY cr.created_at DESC`, [T]),
    q(`SELECT m.full_name, m.member_number, s.ends_on, (s.ends_on - current_date) AS days_left
       FROM member_subscriptions s JOIN members m ON m.id=s.member_id
       WHERE s.tenant_id=$1 AND s.status='active' AND s.ends_on BETWEEN current_date AND current_date + 7
       ORDER BY s.ends_on LIMIT 10`, [T]),
    q(`SELECT d::date AS day, count(a.id) AS c FROM generate_series(current_date - 13, current_date, '1 day') d
       LEFT JOIN attendance_events a ON a.tenant_id=$1 AND a.kind='check_in' AND a.result='ok' AND a.at::date=d
       GROUP BY d ORDER BY d`, [T]),
    q(`SELECT extract(hour FROM a.at)::int AS h, count(*) AS c FROM attendance_events a
       WHERE a.tenant_id=$1 AND a.kind='check_in' AND a.result='ok' AND a.at > now() - interval '30 days'
       GROUP BY 1 ORDER BY 1`, [T]),
  ]);
  const res = searchParams?.result; const msg = searchParams?.msg;
  const week = Number(wk.rows[0]?.c || 0);
  const deniedToday = Number(dayQ.rows[0]?.denied || 0);
  const hourMap: Record<number, number> = {};
  byHour.rows.forEach((r: any) => { hourMap[Number(r.h)] = Number(r.c); });
  const hourPoints = [];
  for (let h = 5; h <= 23; h++) hourPoints.push({ label: h % 3 === 0 ? String(h) : '', value: hourMap[h] || 0 });
  return (
    <>
      <div className="pagehead"><h1>Attendance</h1><span className="mut sm">{today.rows[0].c} check-ins today</span></div>
      <div className="grid c4" style={{ marginBottom: 20 }}>
        <Stat v={today.rows[0].c} l="Check-ins today" />
        <Stat v={week} l="Check-ins, last 7 days" />
        <Stat v={deniedToday} l="Denied today" />
        <Stat v={expiring.rowCount} l="Memberships expiring in 7 days" />
      </div>
      {res && <div className={`flash ${res === 'ok' ? '' : res === 'pending' ? '' : 'err'}`}>{msg} ({res.replace(/_/g, ' ')})</div>}
      <div className="grid c3" style={{ gridTemplateColumns: '340px 1fr 320px' }}>
        <div className="card">
          <Scanner />
          <hr style={{ border: 0, borderTop: '1px solid var(--line)', margin: '16px 0' }} />
          <h3>Paste token</h3>
          <p className="sm mut">Fallback when the camera is not available: scan with a USB scanner or paste the credential token.</p>
          <form action={checkIn}>
            <label>QR token</label><input name="token" required placeholder="scan or paste token" />
            <button className="btn" style={{ marginTop: 14 }}>Check in</button>
          </form>
        </div>
        <div className="card">
          <h3 style={{ marginBottom: 12 }}>Live feed</h3>
          <table className="tbl"><thead><tr><th>Member</th><th>Result</th><th>Source</th><th>Time</th></tr></thead><tbody>
            {feed.rows.map((r: any) => <tr key={r.id}><td><div className="row" style={{ gap: 10 }}>
              <span className="avatar" style={{ width: 32, height: 32, fontSize: 13 }}>{r.full_name.split(' ').map((w: string) => w[0]).slice(0, 2).join('')}</span>
              <div><b className="sm">{r.full_name}</b><br /><span className="mut sm">{r.member_number}</span></div></div></td>
              <td><Pill s={r.result} /></td><td className="sm mut"><span className="badge">{r.source.replace(/_/g, ' ')}</span></td>
              <td className="sm mut">{new Date(r.at).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}</td></tr>)}
          </tbody></table>
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <div className="card">
            <h3>Manual check-in</h3>
            <p className="sm mut">For a member without their phone. No active membership sends the request for owner approval.</p>
            <form action={manualCheckIn}>
              <label>Member</label>
              <select name="member_id" required>
                <option value="">Choose member</option>
                {members.rows.map((m: any) => (
                  <option key={m.id} value={m.id}>{m.full_name} ({m.member_number}){m.has_active ? '' : ' - no active plan'}</option>
                ))}
              </select>
              <label style={{ marginTop: 10 }}>Note (optional)</label>
              <input name="note" placeholder="e.g. forgot phone" />
              <button className="btn" style={{ marginTop: 14 }}>Check in manually</button>
            </form>
          </div>
          <div className="card">
            <h3>Pending approvals</h3>
            {pending.rowCount === 0 && <p className="sm mut">Nothing waiting.</p>}
            {pending.rows.map((r: any) => (
              <div key={r.id} style={{ marginTop: 10, paddingTop: 10, borderTop: '1px solid var(--line)' }}>
                <b className="sm">{r.full_name}</b> <span className="mut sm">{r.member_number}</span>
                <div className="sm mut">{r.note || 'No active membership'} - asked by {r.requested_by_name || 'staff'}</div>
                {approver ? (
                  <div className="row" style={{ gap: 8, marginTop: 8 }}>
                    <form action={decideCheckin}><input type="hidden" name="request_id" value={r.id} /><input type="hidden" name="decision" value="approved" /><button className="btn sm">Approve</button></form>
                    <form action={decideCheckin}><input type="hidden" name="request_id" value={r.id} /><input type="hidden" name="decision" value="denied" /><button className="btn sec sm">Deny</button></form>
                  </div>
                ) : <div className="sm mut" style={{ marginTop: 6 }}>Waiting for owner or manager.</div>}
              </div>
            ))}
          </div>
          <div className="card">
            <h3>Expiring soon</h3>
            {expiring.rowCount === 0 && <p className="sm mut">No memberships ending in the next 7 days.</p>}
            {expiring.rows.map((r: any, i: number) => (
              <div key={i} className="row" style={{ justifyContent: 'space-between', marginTop: 8 }}>
                <span className="sm"><b>{r.full_name}</b> <span className="mut">{r.member_number}</span></span>
                <span className="sm" style={{ color: '#E58A00' }}>{r.days_left} day{r.days_left === 1 ? '' : 's'} left</span>
              </div>
            ))}
            {expiring.rowCount > 0 && <Link href="/portal/members" className="sm" style={{ display: 'inline-block', marginTop: 10 }}>Open members to renew</Link>}
          </div>
          {demo && (
            <div className="card">
              <h3>Demo tokens</h3>
              <p className="sm mut">Visible only in demo mode (FITMORA_DEMO=1).</p>
              {creds.rows.map((c: any) => (
                <div key={c.token} style={{ marginTop: 10 }}>
                  <div className="sm"><b>{c.full_name}</b> <span className="mut">{c.member_number}</span></div>
                  <code className="sm" style={{ wordBreak: 'break-all', color: 'var(--accent)' }}>{c.token}</code>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
      <div className="grid c2" style={{ marginTop: 16 }}>
        <div className="card">
          <h3 style={{ marginBottom: 10 }}>Check-ins, last 14 days</h3>
          <Bars points={byDay.rows.map((r: any) => ({ label: new Date(r.day).toLocaleDateString('en-IN', { day: 'numeric' }), value: Number(r.c) }))} height={150} />
        </div>
        <div className="card">
          <h3 style={{ marginBottom: 10 }}>Peak hours, last 30 days</h3>
          <p className="sm mut" style={{ marginBottom: 8 }}>Hour of day (5 to 23).</p>
          <Bars points={hourPoints} color="var(--accent)" height={150} />
        </div>
      </div>
    </>
  );
}
