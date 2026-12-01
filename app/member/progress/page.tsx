'use client';
import { useState } from 'react';
import { TabBar, useApi, fmtD } from '../ui';

function Chart({ entries }: { entries: any[] }) {
  const pts = entries.filter(e => e.weight_kg != null).slice(0, 12).reverse();
  if (pts.length < 2) return null;
  const W = 340, H = 120, P = 14;
  const ws = pts.map(p => Number(p.weight_kg));
  const min = Math.min(...ws) - 1, max = Math.max(...ws) + 1;
  const x = (i: number) => P + (i * (W - 2 * P)) / (pts.length - 1);
  const y = (w: number) => H - P - ((w - min) / (max - min)) * (H - 2 * P);
  const d = pts.map((p, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(Number(p.weight_kg)).toFixed(1)}`).join(' ');
  return (
    <svg viewBox={`0 0 ${W} ${H}`} style={{ width: '100%', display: 'block' }}>
      <path d={d} fill="none" stroke="var(--brand)" strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" />
      {pts.map((p, i) => <circle key={i} cx={x(i)} cy={y(Number(p.weight_kg))} r="3.5" fill="var(--brand)" />)}
    </svg>
  );
}

export default function Progress() {
  const { data, err } = useApi('/api/v1/member/progress');
  const [weight, setWeight] = useState('');
  const [waist, setWaist] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  if (!data) return <div className="mob"><div style={{ padding: 24 }}><div className="skl" style={{ height: 34, width: '55%' }} /><div className="skl" style={{ height: 150, marginTop: 14 }} /><div className="skl" style={{ height: 90, marginTop: 12 }} /></div></div>;
  const entries = data.entries;
  const latest = entries.find((e: any) => e.weight_kg != null);
  async function save() {
    setBusy(true); setMsg('');
    const r = await fetch('/api/v1/member/progress', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ weight_kg: weight, waist_cm: waist }) });
    const j = await r.json();
    setBusy(false);
    if (r.ok) location.reload(); else setMsg(j.error || 'Could not save.');
  }
  return (
    <div>
      <div className="mobhead"><div className="big">Progress</div>
        <div className="mut sm">{latest ? `Latest: ${latest.weight_kg} kg on ${fmtD(latest.measured_on)}` : 'Track your weight and measurements'}</div></div>
      <div style={{ padding: '0 18px' }}>
        <div className="card" style={{ marginTop: 14 }}>
          <div className="row" style={{ justifyContent: 'space-between' }}>
            <div><div className="sm mut">Gym visits, last 90 days</div><div style={{ fontSize: 22, fontWeight: 800 }}>{data.checkins_90d}</div></div>
            {latest && <div style={{ textAlign: 'right' }}><div className="sm mut">Current weight</div><div style={{ fontSize: 22, fontWeight: 800 }}>{latest.weight_kg} kg</div></div>}
          </div>
          <div style={{ marginTop: 12 }}><Chart entries={entries} /></div>
        </div>
        <div className="card" style={{ marginTop: 14 }}>
          <b className="sm">Log today</b>
          <div className="grid c2" style={{ gap: 10, marginTop: 8 }}>
            <div><label style={{ marginTop: 0 }}>Weight (kg)</label><input inputMode="decimal" value={weight} onChange={e => setWeight(e.target.value)} placeholder="72.5" /></div>
            <div><label style={{ marginTop: 0 }}>Waist (cm, optional)</label><input inputMode="decimal" value={waist} onChange={e => setWaist(e.target.value)} placeholder="84" /></div>
          </div>
          {msg && <div className="flash err" style={{ marginTop: 10 }}>{msg}</div>}
          <button className="btn" style={{ width: '100%', marginTop: 12 }} disabled={busy} onClick={save}>{busy ? 'Saving...' : 'Save entry'}</button>
        </div>
        <div style={{ marginTop: 16 }}>
          <div className="sm mut" style={{ marginBottom: 8, fontWeight: 600 }}>History</div>
          {entries.length === 0 && <div className="card" style={{ padding: 18 }}><b className="sm">No entries yet</b><p className="sm mut" style={{ marginTop: 4 }}>Log your first weight above. Entries build your trend chart over time.</p></div>}
          {entries.length > 0 && <div className="card" style={{ padding: '6px 18px' }}>
            {entries.map((e: any, i: number) => (
              <div key={i} className="row" style={{ justifyContent: 'space-between', padding: '10px 0', borderBottom: i < entries.length - 1 ? '1px solid var(--line)' : 'none' }}>
                <div><b className="sm">{fmtD(e.measured_on)}</b>{e.note && <div className="sm mut">{e.note}</div>}</div>
                <div className="sm" style={{ fontWeight: 700 }}>{e.weight_kg != null ? `${e.weight_kg} kg` : ''}{e.waist_cm != null ? ` · ${e.waist_cm} cm` : ''}</div>
              </div>))}
          </div>}
        </div>
      </div>
      <TabBar />
    </div>
  );
}
