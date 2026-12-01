'use client';
import { Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Loading } from '../../ui';

type SetRow = { kg: string; reps: string; type: 'normal' | 'warmup' | 'drop' | 'failure'; done: boolean };
type Ex = { exercise_id: string; name: string; muscle: string; rest_s: number; note: string; media_url: string; sets: SetRow[] };

const TYPE_LABEL: Record<string, string> = { normal: '', warmup: 'W', drop: 'D', failure: 'F' };
const TYPE_COLOR: Record<string, string> = { normal: 'var(--mut)', warmup: '#FF9500', drop: '#007AFF', failure: '#FF3B30' };
const nextType = (t: string) => t === 'normal' ? 'warmup' : t === 'warmup' ? 'drop' : t === 'drop' ? 'failure' : 'normal';
const fmtT = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;

function LiveInner() {
  const params = useSearchParams();
  const router = useRouter();
  const [data, setData] = useState<any>(null);
  const [exs, setExs] = useState<Ex[]>([]);
  const [title, setTitle] = useState('Workout');
  const [elapsed, setElapsed] = useState(0);
  const [rest, setRest] = useState<Record<number, number>>({}); // exercise index -> seconds left
  const [restTotal, setRestTotal] = useState<Record<number, number>>({});
  const [picker, setPicker] = useState(false);
  const [search, setSearch] = useState('');
  const [finishing, setFinishing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [doneFlash, setDoneFlash] = useState(-1);
  const [playing, setPlaying] = useState<{ url: string; name: string } | null>(null);
  const startRef = useRef(Date.now());

  useEffect(() => {
    fetch('/api/v1/member/workouts').then(r => r.status === 401 ? (location.href = '/login') as any : r.json()).then(d => {
      setData(d);
      const day = params.get('day');
      if (d && d.assignment && day !== null && d.assignment.split[+day]) {
        const dd = d.assignment.split[+day];
        setTitle(dd.day);
        setExs(dd.items.map((it: any) => {
          const ex = d.exercises.find((e: any) => e.id === it.exercise_id) || {};
          const sets: SetRow[] = [];
          for (let i = 0; i < (it.sets || 3); i++) sets.push({ kg: it.target_weight ? String(it.target_weight) : '', reps: String(it.reps || ''), type: 'normal', done: false });
          return { exercise_id: it.exercise_id, name: ex.name || 'Exercise', muscle: [ex.muscle_group, ex.equipment].filter(Boolean).join(' - '), rest_s: it.rest_s || 90, note: '', media_url: ex.media_url || '', sets };
        }));
      }
    });
  }, []);

  useEffect(() => {
    const t = setInterval(() => {
      setElapsed(Math.floor((Date.now() - startRef.current) / 1000));
      setRest(r => {
        const n = { ...r };
        for (const k of Object.keys(n)) { n[+k] = Math.max(0, n[+k] - 1); if (n[+k] === 0) setDoneFlash(+k); }
        return n;
      });
    }, 1000);
    return () => clearInterval(t);
  }, []);
  useEffect(() => { if (doneFlash >= 0) { const t = setTimeout(() => setDoneFlash(-1), 3000); return () => clearTimeout(t); } }, [doneFlash]);

  const stats = useMemo(() => {
    let sets = 0, vol = 0;
    for (const e of exs) for (const s of e.sets) if (s.done) { sets++; vol += (Number(s.kg) || 0) * (Number(s.reps) || 0); }
    return { sets, vol };
  }, [exs]);

  const upd = (i: number, fn: (e: Ex) => Ex) => setExs(xs => xs.map((e, k) => k === i ? fn(e) : e));
  const setRow = (i: number, j: number, patch: Partial<SetRow>) => upd(i, e => ({ ...e, sets: e.sets.map((s, k) => k === j ? { ...s, ...patch } : s) }));

  function toggleDone(i: number, j: number) {
    const s = exs[i].sets[j];
    setRow(i, j, { done: !s.done });
    if (!s.done) {
      const r = exs[i].rest_s || 90;
      setRest(rs => ({ ...rs, [i]: r }));
      setRestTotal(rs => ({ ...rs, [i]: r }));
    }
  }

  const bumpRest = (i: number, d: number) => {
    setRest(rs => ({ ...rs, [i]: Math.max(0, (rs[i] || 0) + d) }));
    setRestTotal(rs => ({ ...rs, [i]: Math.max(5, (rs[i] || 0) + d) }));
  };

  function addExercise(lib: any) {
    setExs(xs => [...xs, {
      exercise_id: lib.id, name: lib.name, muscle: [lib.muscle_group, lib.equipment].filter(Boolean).join(' - '),
      rest_s: 90, note: '', media_url: lib.media_url || '', sets: [{ kg: '', reps: '', type: 'normal', done: false }],
    }]);
    setPicker(false); setSearch('');
  }

  async function save() {
    setSaving(true);
    const anyUndone = exs.some(e => e.sets.some(s => !s.done));
    const res = await fetch('/api/v1/member/workouts/log', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        assignment_id: data?.assignment?.id || '', day_label: title, duration_s: elapsed, completed: !anyUndone,
        logged: exs.map(e => ({ exercise_id: e.exercise_id, note: e.note, sets: e.sets.map(s => ({ kg: Number(s.kg) || 0, reps: Number(s.reps) || 0, type: s.type, done: s.done })) })),
      }),
    });
    setSaving(false);
    if (res.ok) router.push('/member/workouts?saved=1'); else alert('Could not save. Try again.');
  }

  if (!data) return <div className="mob"><Loading /></div>;
  const lib = (data.library || []).filter((l: any) => !search || l.name.toLowerCase().includes(search.toLowerCase()));

  return (
    <div className="mob" style={{ paddingBottom: 40 }}>
      {/* Sticky workout bar: stopwatch, sets, volume, finish (HEVY pattern) */}
      <div style={{ position: 'sticky', top: 0, zIndex: 5, background: 'var(--panel)', borderBottom: '1px solid var(--line)', padding: '12px 16px' }}>
        <div className="row" style={{ justifyContent: 'space-between', alignItems: 'center' }}>
          <div>
            <div className="sm mut" style={{ fontWeight: 600 }}>{title}</div>
            <div style={{ fontSize: 20, fontWeight: 800, fontVariantNumeric: 'tabular-nums' }}>{fmtT(elapsed)}</div>
          </div>
          <div style={{ textAlign: 'center' }}>
            <div style={{ fontSize: 17, fontWeight: 800 }}>{stats.sets}</div>
            <div className="sm mut">sets</div>
          </div>
          <div style={{ textAlign: 'center' }}>
            <div style={{ fontSize: 17, fontWeight: 800 }}>{stats.vol.toLocaleString('en-IN')}</div>
            <div className="sm mut">kg volume</div>
          </div>
          <button className="btn sm" onClick={() => setFinishing(true)}>Finish</button>
        </div>
      </div>

      <div style={{ padding: '0 14px' }}>
        {exs.map((e, i) => (
          <div className="card" key={i} style={{ marginTop: 12, padding: 0, overflow: 'hidden', outline: doneFlash === i ? '2px solid var(--ok)' : 'none' }}>
            <div style={{ padding: '12px 14px 8px' }}>
              <div className="row" style={{ justifyContent: 'space-between' }}>
                <div>
                  <div className="row" style={{ gap: 6, alignItems: 'center' }}>
                    <b className="sm" style={{ fontSize: 14 }}>{e.name}</b>
                    {e.media_url && <button className="sm" style={{ border: 'none', background: 'var(--bg)', borderRadius: 8, padding: '2px 8px', color: 'var(--accent)', fontWeight: 700, fontSize: 11 }}
                      onClick={() => setPlaying({ url: e.media_url, name: e.name })}>&#9654; demo</button>}
                  </div>
                  {e.muscle && <div className="sm mut" style={{ fontSize: 12 }}>{e.muscle}</div>}
                </div>
                <button className="sm" style={{ background: 'none', border: 'none', color: 'var(--mut)', fontSize: 18, padding: '0 2px' }}
                  onClick={() => setExs(xs => xs.filter((_, k) => k !== i))}>&#10005;</button>
              </div>
              {/* Rest timer chip (auto-starts when a set is marked done) */}
              {(rest[i] || 0) > 0 ? (
                <div className="row" style={{ gap: 8, marginTop: 8, background: 'var(--bg)', borderRadius: 10, padding: '6px 10px', alignItems: 'center' }}>
                  <span className="sm" style={{ fontWeight: 800, fontVariantNumeric: 'tabular-nums', color: 'var(--accent)' }}>Rest {fmtT(rest[i])}</span>
                  <span style={{ flex: 1 }} />
                  <button className="sm" style={{ border: '1px solid var(--line)', background: 'var(--panel)', borderRadius: 8, padding: '2px 8px' }} onClick={() => bumpRest(i, -15)}>-15s</button>
                  <button className="sm" style={{ border: '1px solid var(--line)', background: 'var(--panel)', borderRadius: 8, padding: '2px 8px' }} onClick={() => bumpRest(i, 15)}>+15s</button>
                  <button className="sm" style={{ border: 'none', background: 'none', color: 'var(--mut)', padding: '2px 4px' }} onClick={() => setRest(rs => ({ ...rs, [i]: 0 }))}>Skip</button>
                </div>
              ) : (
                <div className="sm mut" style={{ marginTop: 6, fontSize: 12 }}>rest {fmtT(restTotal[i] || e.rest_s)} after each set</div>
              )}
            </div>
            {/* Set table: SET | PREVIOUS | KG | REPS | done */}
            <div style={{ padding: '0 10px 6px' }}>
              <div className="row sm mut" style={{ fontSize: 10.5, fontWeight: 700, letterSpacing: '.05em', padding: '4px 4px', gap: 6 }}>
                <span style={{ width: 34, textAlign: 'center' }}>SET</span>
                <span style={{ flex: 1.2, textAlign: 'center' }}>PREVIOUS</span>
                <span style={{ width: 56, textAlign: 'center' }}>KG</span>
                <span style={{ width: 56, textAlign: 'center' }}>REPS</span>
                <span style={{ width: 40 }} />
              </div>
              {e.sets.map((s, j) => (
                <div key={j} className="row" style={{ gap: 6, alignItems: 'center', padding: '3px 4px', borderRadius: 8, background: s.done ? 'rgba(52,199,89,.12)' : 'transparent' }}>
                  <button style={{ width: 34, height: 30, border: 'none', background: 'none', fontWeight: 800, color: TYPE_COLOR[s.type], fontSize: 13 }}
                    title="Tap to change set type" onClick={() => setRow(i, j, { type: nextType(s.type) as any })}>{TYPE_LABEL[s.type] || j + 1}</button>
                  <span className="sm mut" style={{ flex: 1.2, textAlign: 'center', fontSize: 12 }}>{(data.previous || {})[e.exercise_id] || '-'}</span>
                  <input inputMode="decimal" value={s.kg} placeholder="0" disabled={s.done}
                    style={{ width: 56, textAlign: 'center', padding: '6px 4px', borderRadius: 8, border: '1px solid var(--line)', background: s.done ? 'transparent' : 'var(--panel)' }}
                    onChange={ev => setRow(i, j, { kg: ev.target.value.replace(/[^0-9.]/g, '') })} />
                  <input inputMode="numeric" value={s.reps} placeholder="0" disabled={s.done}
                    style={{ width: 56, textAlign: 'center', padding: '6px 4px', borderRadius: 8, border: '1px solid var(--line)', background: s.done ? 'transparent' : 'var(--panel)' }}
                    onChange={ev => setRow(i, j, { reps: ev.target.value.replace(/[^0-9]/g, '') })} />
                  <button style={{ width: 40, height: 30, border: 'none', borderRadius: 8, fontSize: 15, fontWeight: 800, background: s.done ? 'var(--ok)' : 'var(--bg)', color: s.done ? '#fff' : 'var(--mut)' }}
                    onClick={() => toggleDone(i, j)}>&#10003;</button>
                </div>
              ))}
              <div className="row" style={{ gap: 8, padding: '6px 4px 8px' }}>
                <button className="sm" style={{ flex: 1, border: '1px dashed var(--line)', background: 'none', borderRadius: 8, padding: 7, color: 'var(--mut)', fontWeight: 600 }}
                  onClick={() => upd(i, e2 => ({ ...e2, sets: [...e2.sets, { ...e2.sets[e2.sets.length - 1], done: false }] }))}>+ Add set</button>
                {e.sets.length > 1 && <button className="sm" style={{ border: 'none', background: 'none', color: 'var(--mut)', padding: 7 }}
                  onClick={() => upd(i, e2 => ({ ...e2, sets: e2.sets.slice(0, -1) }))}>Remove</button>}
              </div>
            </div>
          </div>))}

        <button className="btn sec" style={{ width: '100%', marginTop: 14 }} onClick={() => setPicker(true)}>+ Add exercise</button>
        <button className="sm" style={{ width: '100%', marginTop: 10, border: 'none', background: 'none', color: 'var(--bad)', fontWeight: 600, padding: 8 }}
          onClick={() => router.push('/member/workouts')}>Discard workout</button>
      </div>

      {/* Exercise picker sheet */}
      {picker && (
        <div style={{ position: 'fixed', inset: 0, zIndex: 20, background: 'rgba(0,0,0,.35)' }} onClick={() => setPicker(false)}>
          <div style={{ position: 'absolute', left: 0, right: 0, bottom: 0, maxWidth: 430, margin: '0 auto', background: 'var(--panel)', borderRadius: '18px 18px 0 0', padding: 16, maxHeight: '76vh', overflowY: 'auto' }} onClick={ev => ev.stopPropagation()}>
            <b>Add exercise</b>
            <input autoFocus value={search} onChange={ev => setSearch(ev.target.value)} placeholder="Search exercises"
              style={{ width: '100%', marginTop: 10, padding: 10, borderRadius: 10, border: '1px solid var(--line)' }} />
            {lib.slice(0, 40).map((l: any) => (
              <div key={l.id} className="row" style={{ justifyContent: 'space-between', padding: '11px 2px', borderBottom: '1px solid var(--line)', cursor: 'pointer' }} onClick={() => addExercise(l)}>
                <div><div className="row" style={{ gap: 6, alignItems: 'center' }}><div className="sm" style={{ fontWeight: 700 }}>{l.name}</div>
                  {l.media_url && <span className="sm" style={{ color: 'var(--accent)', fontSize: 11, fontWeight: 700 }}
                    onClick={ev => { ev.stopPropagation(); setPlaying({ url: l.media_url, name: l.name }); }}>&#9654; demo</span>}</div>
                  <div className="sm mut" style={{ fontSize: 12 }}>{[l.muscle_group, l.equipment].filter(Boolean).join(' - ')}</div></div>
                <span style={{ color: 'var(--accent)', fontWeight: 800, fontSize: 18 }}>+</span>
              </div>))}
            {!lib.length && <p className="sm mut" style={{ padding: '14px 2px' }}>No matches.</p>}
          </div>
        </div>
      )}

      {/* Exercise demo video sheet */}
      {playing && (
        <div style={{ position: 'fixed', inset: 0, zIndex: 30, background: 'rgba(0,0,0,.55)' }} onClick={() => setPlaying(null)}>
          <div style={{ position: 'absolute', left: 0, right: 0, bottom: 0, maxWidth: 430, margin: '0 auto', background: 'var(--panel)', borderRadius: '18px 18px 0 0', padding: 16 }} onClick={ev => ev.stopPropagation()}>
            <div className="row" style={{ justifyContent: 'space-between', alignItems: 'center' }}>
              <b className="sm">{playing.name}</b>
              <button className="sm" style={{ border: 'none', background: 'none', color: 'var(--mut)', fontSize: 16 }} onClick={() => setPlaying(null)}>&#10005;</button>
            </div>
            <video src={playing.url} controls autoPlay loop playsInline
              style={{ width: '100%', borderRadius: 12, marginTop: 10, background: '#000', maxHeight: '55vh' }} />
          </div>
        </div>
      )}

      {/* Finish sheet: workout summary */}
      {finishing && (
        <div style={{ position: 'fixed', inset: 0, zIndex: 20, background: 'rgba(0,0,0,.35)' }} onClick={() => setFinishing(false)}>
          <div style={{ position: 'absolute', left: 0, right: 0, bottom: 0, maxWidth: 430, margin: '0 auto', background: 'var(--panel)', borderRadius: '18px 18px 0 0', padding: 20 }} onClick={ev => ev.stopPropagation()}>
            <b style={{ fontSize: 17 }}>Workout summary</b>
            <div className="row" style={{ gap: 10, marginTop: 14 }}>
              {[[fmtT(elapsed), 'duration'], [String(stats.sets), 'sets done'], [stats.vol.toLocaleString('en-IN'), 'kg volume'], [String(exs.length), 'exercises']].map(([v, l]) => (
                <div key={l as string} className="card" style={{ flex: 1, textAlign: 'center', padding: '10px 4px' }}>
                  <div style={{ fontWeight: 800, fontSize: 16 }}>{v}</div><div className="sm mut" style={{ fontSize: 11 }}>{l}</div>
                </div>))}
            </div>
            {exs.some(e => e.sets.some(s => !s.done)) && <p className="sm" style={{ marginTop: 10, color: 'var(--warn)' }}>Some sets are not marked done, so this saves as a partial session.</p>}
            <button className="btn" style={{ width: '100%', marginTop: 14 }} disabled={saving || !stats.sets} onClick={save}>{saving ? 'Saving...' : 'Save workout'}</button>
            {!stats.sets && <p className="sm mut" style={{ marginTop: 8, textAlign: 'center' }}>Mark at least one set done to save.</p>}
            <button className="btn sec" style={{ width: '100%', marginTop: 8 }} onClick={() => setFinishing(false)}>Keep going</button>
          </div>
        </div>
      )}
    </div>
  );
}

export default function Live() {
  return <Suspense fallback={<div className="mob"><Loading /></div>}><LiveInner /></Suspense>;
}
