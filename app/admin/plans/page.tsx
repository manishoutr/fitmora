import { q } from '../../../lib/db';
import { FEATURE_CATALOG } from '../../../lib/entitlements';
import { savePlan, saveAddon } from '../actions';
export const dynamic = 'force-dynamic';

const TIERS: [string, string][] = [['starter', 'Starter features'], ['growth', 'Growth features'], ['pro', 'Pro features']];

export default async function Plans() {
  const plans = (await q('SELECT * FROM saas_plans ORDER BY sort, annual_price')).rows;
  const addons = (await q('SELECT * FROM saas_addons ORDER BY sort')).rows;
  const counts = (await q(`SELECT saas_plan_id, count(*)::int AS c FROM tenant_subscriptions WHERE status='active' GROUP BY 1`)).rows;
  const cnt = (id: string) => counts.find((x: any) => x.saas_plan_id === id)?.c || 0;
  return (
    <>
      <div className="pagehead"><h1>SaaS plans</h1><span className="sm mut">Prices are per gym, before GST. Edit anything and save; limits and features apply to each gym on that plan straight away.</span></div>
      <div style={{ display: 'grid', gap: 16 }}>
        {plans.map((p: any) => (
          <form key={p.id} action={savePlan} className="card">
            <input type="hidden" name="plan_id" value={p.id} />
            <div className="row" style={{ justifyContent: 'space-between', marginBottom: 12 }}>
              <h3 style={{ margin: 0 }}>{p.name} {p.badge && <span className="pill info" style={{ marginLeft: 8 }}>{p.badge}</span>}</h3>
              <span className="sm mut">{cnt(p.id)} gym{cnt(p.id) === 1 ? '' : 's'} on this plan</span>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: '340px 1fr', gap: 28 }}>
              <div>
                <label>Plan name</label><input name="name" defaultValue={p.name} required />
                <label>Tagline</label><input name="tagline" defaultValue={p.tagline || ''} />
                <label>Badge (optional)</label><input name="badge" defaultValue={p.badge || ''} />
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                  <div><label>Monthly (Rs)</label><input name="monthly_price" type="number" min="0" defaultValue={Number(p.monthly_price)} /></div>
                  <div><label>Annual (Rs)</label><input name="annual_price" type="number" min="0" defaultValue={Number(p.annual_price)} /></div>
                </div>
                <div className="sm mut" style={{ marginTop: 4 }}>Annual saves Rs {(Number(p.monthly_price) * 12 - Number(p.annual_price)).toLocaleString('en-IN')} vs 12 months.</div>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 10 }}>
                  <div><label>Members</label><input name="member_limit" type="number" min="0" defaultValue={p.member_limit ?? ''} placeholder="Unlimited" /></div>
                  <div><label>Staff</label><input name="staff_limit" type="number" min="0" defaultValue={p.staff_limit ?? ''} placeholder="Unlimited" /></div>
                  <div><label>Locations</label><input name="location_limit" type="number" min="0" defaultValue={p.location_limit ?? ''} placeholder="Unlimited" /></div>
                </div>
                <label style={{ display: 'flex', gap: 8, alignItems: 'center', marginTop: 14 }}><input type="checkbox" name="active" defaultChecked={p.active} style={{ width: 'auto' }} /> Available for new gyms</label>
                <button className="btn" style={{ marginTop: 16 }}>Save {p.name}</button>
              </div>
              <div style={{ columnCount: 2, columnGap: 24 }}>
                {TIERS.map(([tier, title]) => (
                  <div key={tier} style={{ breakInside: 'avoid', marginBottom: 14 }}>
                    <div className="sm mut" style={{ fontWeight: 700, textTransform: 'uppercase', fontSize: 11, letterSpacing: '.05em', marginBottom: 6 }}>{title}</div>
                    {FEATURE_CATALOG.filter(f => f.tier === tier).map(f => (
                      <label key={f.key} style={{ display: 'flex', gap: 8, alignItems: 'flex-start', fontSize: 13, margin: '5px 0', fontWeight: 400 }}>
                        <input type="checkbox" name={'f_' + f.key} defaultChecked={!!p.features?.[f.key]} style={{ width: 'auto', marginTop: 3 }} />
                        <span>{f.label}{f.status !== 'built' && <span className="mut" style={{ fontSize: 11 }}> {f.status === 'partial' ? ' (partly built)' : f.status === 'ops' ? ' (service)' : ' (not built yet)'}</span>}</span>
                      </label>))}
                  </div>))}
              </div>
            </div>
          </form>))}
        <div className="card">
          <h3 style={{ marginBottom: 10 }}>Add-ons</h3>
          <table className="tbl"><thead><tr><th>Add-on</th><th>Type</th><th>Price (Rs)</th><th>Active</th><th></th></tr></thead><tbody>
            {addons.map((a: any) => (
              <tr key={a.id}><td className="sm"><b>{a.name}</b>{a.note && <div className="mut">{a.note}</div>}</td>
                <td className="sm mut">{a.kind === 'monthly' ? 'per month' : a.kind === 'one_time' ? 'one-time' : 'quoted'}</td>
                <td colSpan={3}>
                  <form action={saveAddon} className="row" style={{ gap: 10 }}>
                    <input type="hidden" name="addon_id" value={a.id} />
                    <input name="price" type="number" min="0" defaultValue={a.price ?? ''} placeholder="Quoted" style={{ width: 110, margin: 0 }} />
                    <label style={{ display: 'flex', gap: 6, alignItems: 'center', margin: 0, fontWeight: 400 }}><input type="checkbox" name="active" defaultChecked={a.active} style={{ width: 'auto' }} /> active</label>
                    <button className="btn sec sm">Save</button>
                  </form></td></tr>))}
          </tbody></table>
        </div>
      </div>
    </>
  );
}
