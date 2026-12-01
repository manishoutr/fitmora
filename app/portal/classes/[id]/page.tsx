import { q } from '../../../../lib/db';
import { currentUser, can } from '../../../../lib/auth';
import { Pill } from '../../../../lib/ui';
import { markBooking, cancelSession, rescheduleSession } from '../../actions';
import { redirect } from 'next/navigation';
import Link from 'next/link';
export const dynamic = 'force-dynamic';

export default async function SessionDetail({ params }: any) {
  const u = await currentUser(); if (!u?.tenant_id) redirect('/login');
  if (!can(u, 'classes.view')) redirect('/portal');
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) redirect('/portal/classes');
  const s = (await q(`SELECT cs.*, ct.name AS type_name, u.full_name AS instructor FROM class_sessions cs JOIN class_types ct ON ct.id=cs.class_type_id LEFT JOIN users u ON u.id=cs.instructor_id WHERE cs.id=$1 AND cs.tenant_id=$2`, [id, u.tenant_id])).rows[0];
  if (!s) redirect('/portal/classes');
  const roster = (await q(`SELECT b.id, b.status, m.full_name, m.member_number FROM bookings b JOIN members m ON m.id=b.member_id WHERE b.class_session_id=$1 AND b.status <> 'cancelled' ORDER BY b.created_at`, [id])).rows;
  const d = new Date(s.starts_at), e = new Date(s.ends_at);
  const pad = (n: number) => String(n).padStart(2, '0');
  const dateV = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const t = (x: Date) => `${pad(x.getHours())}:${pad(x.getMinutes())}`;
  const booked = roster.filter((r: any) => r.status !== 'waitlisted');
  const attended = roster.filter((r: any) => r.status === 'attended').length;
  return (
    <>
      <div className="pagehead">
        <div>
          <Link href="/portal/classes" className="sm" style={{ color: 'var(--brand)' }}>Back to calendar</Link>
          <h1 style={{ marginTop: 4 }}>{s.type_name} {s.cancelled && <span className="pill bad" style={{ fontSize: 15 }}>cancelled</span>}</h1>
          <span className="mut sm">{d.toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'short' })}, {d.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })} to {e.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })} · {s.instructor || 'Instructor TBA'}</span>
        </div>
        <div className="sm" style={{ textAlign: 'right' }}><b style={{ fontSize: 22 }}>{booked.length}/{s.capacity}</b><div className="mut">booked · {attended} attended</div></div>
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0,1fr) 320px', gap: 20, alignItems: 'start' }}>
        <div className="card" style={{ padding: 0 }}>
          <div style={{ padding: '14px 18px', borderBottom: '1px solid var(--line)' }}><b>Roster</b></div>
          <table className="tbl"><thead><tr><th>Member</th><th>Status</th><th style={{ textAlign: 'right' }}>Attendance</th></tr></thead><tbody>
            {roster.map((r: any) => (
              <tr key={r.id}>
                <td className="sm"><Link href={'/portal/members'} style={{ fontWeight: 600 }}>{r.full_name}</Link><div className="mut">{r.member_number}</div></td>
                <td><Pill s={r.status} /></td>
                <td style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
                  {r.status !== 'waitlisted' && !s.cancelled && <>
                    <form action={markBooking} style={{ display: 'inline' }}><input type="hidden" name="session_id" value={id} /><input type="hidden" name="booking_id" value={r.id} /><input type="hidden" name="status" value="attended" /><button className="btn sec sm" style={r.status === 'attended' ? { background: '#E6F6EA', color: '#1E9E44' } : {}}>Attended</button></form>{' '}
                    <form action={markBooking} style={{ display: 'inline' }}><input type="hidden" name="session_id" value={id} /><input type="hidden" name="booking_id" value={r.id} /><input type="hidden" name="status" value="no_show" /><button className="btn sec sm" style={r.status === 'no_show' ? { background: '#FDECEA', color: '#E52D22' } : {}}>No-show</button></form>
                  </>}
                </td>
              </tr>))}
            {roster.length === 0 && <tr><td colSpan={3} className="sm mut" style={{ padding: 28, textAlign: 'center' }}>No bookings yet. Members can book this session from their app.</td></tr>}
          </tbody></table>
        </div>
        {!s.cancelled && (
          <div style={{ display: 'grid', gap: 16 }}>
            <div className="card">
              <h3>Reschedule</h3>
              <form action={rescheduleSession}>
                <input type="hidden" name="session_id" value={id} />
                <label>Date</label><input type="date" name="date" defaultValue={dateV} required />
                <div className="grid c2"><div><label>Start</label><input type="time" name="start" defaultValue={t(d)} required /></div><div><label>End</label><input type="time" name="end" defaultValue={t(e)} required /></div></div>
                <label>Capacity</label><input type="number" name="capacity" min="1" defaultValue={s.capacity} />
                <button className="btn" style={{ marginTop: 14, width: '100%' }}>Save new time</button>
                <p className="sm mut" style={{ marginTop: 8 }}>Booked members keep their spot and get a notification.</p>
              </form>
            </div>
            <div className="card">
              <h3>Cancel session</h3>
              <p className="sm">Cancels all bookings and notifies members.</p>
              <form action={cancelSession}><input type="hidden" name="session_id" value={id} /><button className="btn sec" style={{ color: '#E52D22', marginTop: 10, width: '100%' }}>Cancel this session</button></form>
            </div>
          </div>)}
      </div>
    </>
  );
}
