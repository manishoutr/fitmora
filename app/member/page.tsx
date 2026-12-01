'use client';
import Link from 'next/link';
import { TabBar, useApi, fmtD, fmtR, Loading } from './ui';
import { brandFg } from '../../lib/ui';

function Rings({ visits, streak, classes }: { visits: number; streak: number; classes: number }) {
  const ring = (r: number, pct: number, color: string, key: number) => {
    const c = 2 * Math.PI * r;
    return <circle key={key} cx="70" cy="70" r={r} fill="none" stroke={color} strokeWidth="11" strokeLinecap="round"
      strokeDasharray={`${Math.max(0.02, Math.min(1, pct)) * c} ${c}`} transform="rotate(-90 70 70)" />;
  };
  return (
    <svg width="140" height="140" viewBox="0 0 140 140">
      {[56, 41, 26].map((r, i) => <circle key={'t' + i} cx="70" cy="70" r={r} fill="none" stroke="#F2F2F7" strokeWidth="11" />)}
      {ring(56, visits / 30, '#FA114F', 1)}
      {ring(41, streak / 14, '#34C759', 2)}
      {ring(26, classes / 12, '#007AFF', 3)}
    </svg>
  );
}

export default function MemberHome() {
  const { data } = useApi('/api/v1/member/home');
  if (!data) return <Loading />;
  const t = data.tenant; const s = data.subscription;
  const today = new Date().toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long' });
  return (
    <div style={{ ['--brand' as any]: t.primary_color, ['--accent' as any]: t.accent_color, ['--brand-fg' as any]: brandFg(t.primary_color) }}>
      <div className="mobhead">
        <Link href="/member/notifications" style={{ position: 'absolute', right: 18, top: 18, textDecoration: 'none', color: 'inherit' }}>
          <span style={{ position: 'relative', fontSize: 20 }}>&#128276;
            {data.unread > 0 && <span style={{ position: 'absolute', top: -4, right: -8, background: '#D70015', color: '#fff', borderRadius: 99, fontSize: 10, fontWeight: 800, padding: '1px 5px' }}>{data.unread}</span>}
          </span>
        </Link>
        <div className="mut sm">{today}</div>
        <div className="big">Good day, {data.member.name.split(' ')[0]}</div>
        <div className="mut sm" style={{ marginTop: 2 }}>{t.name}</div>
      </div>
      <div style={{ padding: '0 18px' }}>
        <Link href="/member/card">
          <div className="qrcard" style={{ marginTop: 14 }}>
            <div className="sm" style={{ opacity: .85 }}>{t.name.toUpperCase()}</div>
            <div style={{ fontSize: 18, fontWeight: 800, margin: '4px 0' }}>{s ? s.plan + ' membership' : 'No active membership'}</div>
            <div className="row" style={{ justifyContent: 'space-between' }}>
              <div><div className="sm" style={{ opacity: .8 }}>Member</div><b>{data.member.name}</b></div>
              <span style={{ background: 'rgba(255,255,255,.25)', borderRadius: 999, padding: '3px 10px', fontSize: 12, fontWeight: 700 }}>{s ? s.status.replace(/_/g, ' ') : 'none'}</span>
            </div>
          </div>
        </Link>
        {data.dues > 0 && <div className="flash err" style={{ marginTop: 12 }}>Outstanding dues: {fmtR(data.dues)}. Pay at the front desk.</div>}
        {!data.workout && (
          <div className="card" style={{ marginTop: 14, padding: 18 }}>
            <b className="sm">No workout plan yet</b>
            <p className="sm mut" style={{ marginTop: 4 }}>Your trainer has not assigned a plan. Ask at the front desk and it will show up here.</p>
          </div>)}
        {data.workout && (
          <div className="card" style={{ marginTop: 14, padding: '16px 18px' }}>
            <div className="sm mut" style={{ marginBottom: 10, fontWeight: 600 }}>Today's workout · {data.workout.name}</div>
            {data.workout.split[0]?.items.slice(0, 3).map((i: any, k: number) => (
              <div key={k} className="row" style={{ justifyContent: 'space-between', padding: '7px 0', borderBottom: k < 2 ? '1px solid var(--line)' : 'none' }}>
                <div className="row" style={{ gap: 10 }}>
                  <span className="ico" style={{ background: ['#FA114F', '#34C759', '#007AFF'][k % 3] }}>{k + 1}</span>
                  <b className="sm">Exercise {k + 1}</b>
                </div>
                <b className="sm">{i.sets}×{i.reps}</b>
              </div>))}
            <Link href="/member/workouts" className="linkbtn sm" style={{ display: 'inline-block', marginTop: 10 }}>Open workout plan</Link>
          </div>)}
        <div className="card" style={{ marginTop: 12, display: 'flex', gap: 16, alignItems: 'center' }}>
          <Rings visits={data.checkins_30d} streak={data.streak_days} classes={data.classes_mtd} />
          <div style={{ fontSize: 13, fontWeight: 700, lineHeight: 1.9 }}>
            <div style={{ color: '#FA114F' }}>Visits - {data.checkins_30d}/30</div>
            <div style={{ color: '#1E9E44' }}>Streak - {data.streak_days} {data.streak_days === 1 ? 'day' : 'days'}</div>
            <div style={{ color: '#007AFF' }}>Classes - {data.classes_mtd}/12</div>
            <div className="mut sm" style={{ fontWeight: 400, marginTop: 6 }}>
              {s ? <>Membership valid till<br />{fmtD(s.ends_on)}</> : 'No active membership'}
            </div>
          </div>
        </div>
        {data.classes.length > 0 && <div style={{ marginTop: 16 }}>
          <div className="sm mut" style={{ marginBottom: 8, fontWeight: 600 }}>Upcoming classes</div>
          <div className="card" style={{ padding: '6px 18px' }}>
            {data.classes.map((c: any, i: number) => (
              <div key={c.id} className="row" style={{ justifyContent: 'space-between', padding: '10px 0', borderBottom: i < data.classes.length - 1 ? '1px solid var(--line)' : 'none' }}>
                <div><b className="sm">{c.name}</b><div className="sm mut">{new Date(c.starts_at).toLocaleString('en-IN', { weekday: 'short', hour: '2-digit', minute: '2-digit' })}</div></div>
                {c.my_status
                  ? <span className="badge">{c.my_status}</span>
                  : <Link href="/member/classes" className="linkbtn sm">Book</Link>}
              </div>))}
          </div>
        </div>}
        {data.announcements.length > 0 && <div style={{ marginTop: 16 }}>
          <div className="sm mut" style={{ marginBottom: 8, fontWeight: 600 }}>Announcements</div>
          {data.announcements.map((a: any, i: number) => (
            <div className="card" key={i} style={{ marginBottom: 8, padding: 14 }}>
              <b className="sm">{a.title}</b><p className="sm mut" style={{ marginTop: 2 }}>{a.body}</p>
            </div>))}
        </div>}
      </div>
      <TabBar accent={t.accent_color} />
    </div>
  );
}
