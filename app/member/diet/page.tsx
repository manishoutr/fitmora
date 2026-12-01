'use client';
import { TabBar, useApi, Loading } from '../ui';

const TARGET_LABELS: Record<string, string> = { calories: 'Calories', protein_g: 'Protein (g)', carbs_g: 'Carbs (g)', fat_g: 'Fat (g)', water_l: 'Water (L)' };

export default function Diet() {
  const { data } = useApi('/api/v1/member/diet');
  if (!data) return <Loading />;
  if (data.locked) return (<div><div className="mobhead"><div className="big">Diet plan</div></div><div style={{ padding: '40px 24px', textAlign: 'center' }}><div style={{ fontSize: 34 }}>&#128274;</div><p className="mut" style={{ marginTop: 10 }}>This feature isn't available at your gym yet. Ask the front desk.</p></div><TabBar /></div>);
  const plan = data.plan;
  return (
    <div>
      <div className="mobhead"><div className="big">Diet plan</div>
        <div className="mut sm">{plan ? `from ${plan.trainer || 'your gym'}` : 'No plan assigned yet'}</div></div>
      <div style={{ padding: '0 18px' }}>
        {!plan && <div className="card" style={{ marginTop: 14, padding: 22, textAlign: 'center' }}>
          <div style={{ fontSize: 26 }}>&#129367;</div>
          <b className="sm" style={{ display: 'block', marginTop: 8 }}>No diet plan yet</b>
          <p className="sm mut" style={{ marginTop: 4 }}>Once your trainer sets your targets and meals, they will appear here.</p>
        </div>}
        {plan && Object.keys(plan.targets || {}).length > 0 && (
          <div className="card" style={{ marginTop: 14 }}>
            <b className="sm">Daily targets</b>
            <div className="row" style={{ gap: 10, marginTop: 10, flexWrap: 'wrap' }}>
              {Object.entries(plan.targets).map(([k, v]: any) => (
                <div key={k} style={{ flex: '1 1 30%', background: 'var(--bg)', borderRadius: 12, padding: '10px 12px', textAlign: 'center' }}>
                  <div style={{ fontSize: 18, fontWeight: 800 }}>{v}</div>
                  <div className="sm mut">{TARGET_LABELS[k] || k}</div>
                </div>))}
            </div>
          </div>)}
        {plan && (plan.meals || []).map((m: any, i: number) => (
          <div className="card" key={i} style={{ marginTop: 12 }}>
            <div className="row" style={{ justifyContent: 'space-between' }}>
              <b className="sm">{m.name}</b>
              {m.time && <span className="sm mut">{m.time}</span>}
            </div>
            {(m.items || []).map((it: any, k: number) => (
              <div key={k} className="row" style={{ justifyContent: 'space-between', marginTop: 8 }}>
                <span className="sm">{it.food}</span>
                <span className="sm mut">{it.qty}{it.calories ? ` - ${it.calories} kcal` : ''}</span>
              </div>))}
          </div>))}
        {plan && <p className="sm mut" style={{ marginTop: 14 }}>Nutrition information here is guidance from your trainer, not medical advice.</p>}
      </div>
      <TabBar />
    </div>
  );
}
