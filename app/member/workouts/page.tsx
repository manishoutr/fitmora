'use client';
import { Suspense } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { TabBar, useApi, Loading } from '../ui';

const fmtDur = (s: number) => s ? `${Math.floor(s / 60)} min` : '';
const fmtVol = (v: number) => v ? `${Number(v).toLocaleString('en-IN')} kg` : '';

function WorkoutsInner() {
  const { data } = useApi('/api/v1/member/workouts');
  const params = useSearchParams();
  const saved = params.get('saved') === '1';
  if (!data) return <Loading />;
  if (data.locked) return (<div><div className="mobhead"><div className="big">Workouts</div></div><div style={{ padding: '40px 24px', textAlign: 'center' }}><div style={{ fontSize: 34 }}>&#128274;</div><p className="mut" style={{ marginTop: 10 }}>This feature isn't available at your gym yet. Ask the front desk.</p></div><TabBar /></div>);
  const a = data.assignment;
  const exName = (id: string) => (data.exercises || []).find((e: any) => e.id === id)?.name || 'Exercise';
  return (
    <div>
      <div className="mobhead"><div className="big">Workouts</div>
        <div className="mut sm">{a ? `${a.name} - trainer: ${a.trainer || 'gym'}` : 'Build your own session'}</div></div>
      <div style={{ padding: '0 18px' }}>
        {saved && <div className="card" style={{ marginTop: 14, padding: '10px 14px', borderLeft: '4px solid var(--ok)' }}><b className="sm">Workout saved.</b> <span className="sm mut">Nice work - it is in your history below.</span></div>}

        {/* Start empty workout (HEVY pattern) */}
        <Link href="/member/workouts/live" style={{ textDecoration: 'none' }}>
          <button className="btn" style={{ width: '100%', marginTop: 14, padding: 13, fontSize: 15 }}>+ Start empty workout</button>
        </Link>

        {a && (
          <div className="row" style={{ gap: 10, marginTop: 14 }}>
            <div className="card" style={{ flex: 1, textAlign: 'center', padding: '12px 8px' }}>
              <div style={{ fontSize: 20, fontWeight: 800 }}>{data.sessions_this_week}</div>
              <div className="sm mut">sessions this week</div>
            </div>
            <Link href="/member/diet" style={{ flex: 1, textDecoration: 'none', color: 'inherit' }}>
              <div className="card" style={{ textAlign: 'center', padding: '12px 8px' }}>
                <div style={{ fontSize: 20 }}>&#129367;</div>
                <div className="sm" style={{ fontWeight: 700 }}>Diet plan</div>
              </div>
            </Link>
          </div>)}

        {/* Routines = assigned plan days */}
        {a && <div className="sm mut" style={{ marginTop: 18, fontWeight: 700, letterSpacing: '.05em', fontSize: 11 }}>MY PLAN</div>}
        {a && a.split.map((day: any, i: number) => (
          <div className="card" key={i} style={{ marginTop: 10 }}>
            <div className="row" style={{ justifyContent: 'space-between', alignItems: 'center' }}>
              <b>{day.day}</b>
              <Link href={`/member/workouts/live?day=${i}`} style={{ textDecoration: 'none' }}>
                <button className="btn sm">Start routine</button>
              </Link>
            </div>
            <div className="sm mut" style={{ marginTop: 2 }}>{day.items.length} exercises</div>
            {day.items.map((it: any, k: number) => (
              <div key={k} className="row" style={{ justifyContent: 'space-between', marginTop: 10, paddingBottom: 10, borderBottom: '1px solid var(--line)' }}>
                <div>
                  <div className="sm" style={{ fontWeight: 700 }}>{exName(it.exercise_id)}</div>
                  <div className="sm mut">rest {it.rest_s}s{(data.previous || {})[it.exercise_id] ? ` - last: ${data.previous[it.exercise_id]}` : ''}</div>
                </div>
                <div className="sm" style={{ fontWeight: 700 }}>{it.sets} x {it.reps}</div>
              </div>))}
          </div>))}

        {!a && <div className="card" style={{ marginTop: 14, padding: 22, textAlign: 'center' }}>
          <b className="sm" style={{ display: 'block', marginTop: 4 }}>No plan assigned yet</b>
          <p className="sm mut" style={{ marginTop: 4 }}>Once your trainer builds your workout plan it appears here as routines. You can still start an empty workout above.</p>
        </div>}

        {/* Previous workouts */}
        {data.recent && data.recent.length > 0 && (
          <div>
            <div className="sm mut" style={{ marginTop: 18, fontWeight: 700, letterSpacing: '.05em', fontSize: 11 }}>PREVIOUS WORKOUTS</div>
            {data.recent.map((s: any) => (
              <div className="card" key={s.id} style={{ marginTop: 10, padding: '12px 14px' }}>
                <div className="row" style={{ justifyContent: 'space-between' }}>
                  <b className="sm">{s.day_label || 'Workout'}</b>
                  <span className="sm mut">{new Date(s.at).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}</span>
                </div>
                <div className="sm mut" style={{ marginTop: 4 }}>
                  {[fmtDur(s.duration_s), fmtVol(s.volume_kg), s.completed ? 'completed' : 'partial'].filter(Boolean).join(' - ')}
                </div>
              </div>))}
          </div>)}
        <p className="sm mut" style={{ marginTop: 14 }}>Fitness information here is guidance from your trainer, not medical advice.</p>
      </div>
      <TabBar />
    </div>
  );
}

export default function Workouts() {
  return <Suspense fallback={<Loading />}><WorkoutsInner /></Suspense>;
}
