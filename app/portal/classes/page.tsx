import { q } from '../../../lib/db';
import { currentUser, can } from '../../../lib/auth';
import { redirect } from 'next/navigation';
import Link from 'next/link';
import { addClassSession } from '../actions';
import { hasFeature, tierFor } from '../../../lib/entitlements';
export const dynamic = 'force-dynamic';

const COLORS = ['#007AFF', '#34C759', '#FF9500', '#AF52DE', '#FF2D55', '#5AC8FA', '#8E8E93'];
const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

export default async function Classes({ searchParams }: any) {
  const u = await currentUser(); if (!u?.tenant_id) redirect('/login');
  if (!can(u, 'classes.view')) redirect('/portal');
  const T = u.tenant_id;
  if (!(await hasFeature(T, 'class_booking'))) return (<><div className="pagehead"><h1>Classes and bookings</h1></div><div className="card" style={{ textAlign: 'center', padding: 48 }}><div style={{ fontSize: 34 }}>🔒</div><h3 style={{ marginTop: 8 }}>Not included in your plan</h3><p style={{ marginTop: 6 }}>Class scheduling and bookings are part of the {tierFor('class_booking')} plan and above. Ask your platform admin to upgrade your gym.</p></div></>);
  const sp = (await searchParams) || {};
  const offset = Math.max(-52, Math.min(52, Number(sp.w || 0)));
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const monday = new Date(today); monday.setDate(today.getDate() - ((today.getDay() + 6) % 7) + offset * 7);
  const days = Array.from({ length: 7 }, (_, i) => { const d = new Date(monday); d.setDate(monday.getDate() + i); return d; });
  const end = new Date(monday); end.setDate(end.getDate() + 7);
  const [sessions, types, trainers] = await Promise.all([
    q(`SELECT cs.*, ct.name AS type_name, ct.id AS tid, u.full_name AS instructor,
        (SELECT count(*) FROM bookings b WHERE b.class_session_id=cs.id AND b.status IN ('booked','attended','no_show')) AS booked,
        (SELECT count(*) FROM bookings b WHERE b.class_session_id=cs.id AND b.status='waitlisted') AS waitlisted
       FROM class_sessions cs JOIN class_types ct ON ct.id=cs.class_type_id LEFT JOIN users u ON u.id=cs.instructor_id
       WHERE cs.tenant_id=$1 AND cs.starts_at >= $2 AND cs.starts_at < $3 ORDER BY cs.starts_at`, [T, monday, end]),
    q('SELECT * FROM class_types WHERE tenant_id=$1 ORDER BY name', [T]),
    q(`SELECT id, full_name FROM users WHERE tenant_id=$1 AND role IN ('trainer','gym_owner','gym_manager') AND status='active' ORDER BY full_name`, [T]),
  ]);
  const colorOf = (tid: string) => COLORS[Math.max(0, types.rows.findIndex((t: any) => t.id === tid)) % COLORS.length];
  const label = `${monday.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })} - ${days[6].toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}`;
  const total = sessions.rows.filter((s: any) => !s.cancelled).length;
  const seats = sessions.rows.filter((s: any) => !s.cancelled).reduce((a: number, s: any) => a + s.capacity, 0);
  const filled = sessions.rows.filter((s: any) => !s.cancelled).reduce((a: number, s: any) => a + Number(s.booked), 0);
  return (
    <>
      <div className="pagehead">
        <h1>Classes and bookings</h1>
        <div className="row" style={{ gap: 8 }}>
          <Link className="btn sec sm" href={'/portal/classes?w=' + (offset - 1)}>‹ Prev</Link>
          <Link className="btn sec sm" href="/portal/classes">This week</Link>
          <Link className="btn sec sm" href={'/portal/classes?w=' + (offset + 1)}>Next ›</Link>
        </div>
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0,1fr) 300px', gap: 20, alignItems: 'start' }}>
        <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
          <div className="row" style={{ justifyContent: 'space-between', padding: '14px 18px', borderBottom: '1px solid var(--line)' }}>
            <b>{label}</b>
            <span className="sm mut">{total} sessions · {filled}/{seats} seats booked</span>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, minmax(0,1fr))' }}>
            {days.map((d, i) => {
              const isToday = iso(d) === iso(today);
              const list = sessions.rows.filter((s: any) => iso(new Date(s.starts_at)) === iso(d));
              return (
                <div key={i} style={{ borderLeft: i ? '1px solid var(--line)' : 'none', minHeight: 360, background: isToday ? '#F5F9FF' : 'transparent' }}>
                  <div style={{ textAlign: 'center', padding: '10px 4px', borderBottom: '1px solid var(--line)' }}>
                    <div className="mut" style={{ fontSize: 11, fontWeight: 700, textTransform: 'uppercase' }}>{d.toLocaleDateString('en-IN', { weekday: 'short' })}</div>
                    <div style={{ fontSize: 18, fontWeight: 700, color: isToday ? 'var(--brand)' : 'inherit' }}>{d.getDate()}</div>
                  </div>
                  <div style={{ padding: 6, display: 'grid', gap: 6 }}>
                    {list.map((s: any) => {
                      const c = colorOf(s.tid);
                      const full = Number(s.booked) >= s.capacity;
                      return (
                        <Link key={s.id} href={'/portal/classes/' + s.id} style={{ display: 'block', borderRadius: 10, padding: '7px 8px', background: s.cancelled ? '#F2F2F7' : c + '1A', borderLeft: '3px solid ' + (s.cancelled ? '#C7C7CC' : c), opacity: s.cancelled ? .6 : 1 }}>
                          <div style={{ fontSize: 11, color: 'var(--mut)' }}>{new Date(s.starts_at).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}</div>
                          <div style={{ fontSize: 13, fontWeight: 700, textDecoration: s.cancelled ? 'line-through' : 'none' }}>{s.type_name}</div>
                          <div style={{ fontSize: 11, color: 'var(--mut)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{s.instructor || 'Instructor TBA'}</div>
                          <div style={{ fontSize: 11, fontWeight: 700, marginTop: 3, color: s.cancelled ? 'var(--mut)' : full ? '#E52D22' : '#1E9E44' }}>{s.cancelled ? 'Cancelled' : full ? 'Full' : `${s.capacity - Number(s.booked)} left`}{Number(s.waitlisted) > 0 && !s.cancelled ? ` · ${s.waitlisted} waiting` : ''}</div>
                        </Link>);
                    })}
                    {list.length === 0 && <div className="mut" style={{ fontSize: 12, textAlign: 'center', padding: '16px 0' }}>-</div>}
                  </div>
                </div>);
            })}
          </div>
          <div className="row" style={{ gap: 14, padding: '10px 18px', borderTop: '1px solid var(--line)', flexWrap: 'wrap' }}>
            {types.rows.map((t: any) => <span key={t.id} className="sm row" style={{ gap: 6 }}><span style={{ width: 10, height: 10, borderRadius: 3, background: colorOf(t.id) }} />{t.name}</span>)}
          </div>
        </div>
        <div className="card">
          <h3>Schedule a session</h3>
          <form action={addClassSession}>
            <label>Class type</label><select name="class_type_id">{types.rows.map((t: any) => <option key={t.id} value={t.id}>{t.name}</option>)}</select>
            <label>Instructor</label><select name="instructor_id"><option value="">To be announced</option>{trainers.rows.map((t: any) => <option key={t.id} value={t.id}>{t.full_name}</option>)}</select>
            <label>Date</label><input type="date" name="date" required defaultValue={iso(today)} />
            <div className="grid c2">
              <div><label>Start</label><input type="time" name="start" required /></div>
              <div><label>End</label><input type="time" name="end" required /></div>
            </div>
            <label>Capacity</label><input type="number" name="capacity" defaultValue="20" min="1" />
            <button className="btn" style={{ marginTop: 14, width: '100%' }}>Schedule</button>
          </form>
        </div>
      </div>
    </>
  );
}
