import { q } from '../../../lib/db';
import { usageFor } from '../../../lib/entitlements';
import { Pill } from '../../../lib/ui';
import { fmtDate, fmtINR } from '../../../lib/tenant';
import { changeTenantPlan } from '../actions';
export const dynamic = 'force-dynamic';

export default async function Subscriptions() {
  const [rows, plans] = await Promise.all([
    q(`SELECT t.id, t.name, t.status, ts.billing_cycle, ts.ends_on, ts.saas_plan_id, sp.name AS plan_name, sp.monthly_price, sp.annual_price, sp.member_limit, sp.staff_limit, sp.location_limit
       FROM tenants t LEFT JOIN tenant_subscriptions ts ON ts.tenant_id=t.id AND ts.status='active'
       LEFT JOIN saas_plans sp ON sp.id=ts.saas_plan_id ORDER BY t.created_at`),
    q('SELECT id, name FROM saas_plans WHERE active ORDER BY sort'),
  ]);
  const usage: any = {};
  for (const r of rows.rows) usage[r.id] = await usageFor(r.id);
  const lim = (u: number, l: number | null) => <span style={{ color: l !== null && u >= l ? '#E52D22' : 'inherit', fontWeight: l !== null && u >= l ? 700 : 400 }}>{u} / {l ?? 'unlimited'}</span>;
  return (
    <>
      <div className="pagehead"><h1>Gym subscriptions</h1></div>
      <div className="card">
        <table className="tbl"><thead><tr><th>Gym</th><th>Plan</th><th>Billing</th><th>Price</th><th>Members</th><th>Staff</th><th>Locations</th><th>Renews</th><th></th></tr></thead><tbody>
          {rows.rows.map((g: any) => {
            const u = usage[g.id];
            return (
              <tr key={g.id}>
                <td className="sm"><b>{g.name}</b><div><Pill s={g.status} /></div></td>
                <td colSpan={2}>
                  <form action={changeTenantPlan} className="row" style={{ gap: 8 }} id={'f' + g.id}>
                    <input type="hidden" name="tenant_id" value={g.id} />
                    <select name="plan_id" defaultValue={g.saas_plan_id || ''} style={{ margin: 0, width: 130 }}>{plans.rows.map((p: any) => <option key={p.id} value={p.id}>{p.name}</option>)}</select>
                    <select name="billing_cycle" defaultValue={g.billing_cycle || 'annual'} style={{ margin: 0, width: 110 }}><option value="annual">Annual</option><option value="monthly">Monthly</option></select>
                    <button className="btn sec sm">Change</button>
                  </form></td>
                <td className="sm">{g.plan_name ? (g.billing_cycle === 'monthly' ? fmtINR(g.monthly_price) + '/mo' : fmtINR(g.annual_price) + '/yr') : '-'}</td>
                <td className="sm">{lim(u.members, g.member_limit)}</td>
                <td className="sm">{lim(u.staff, g.staff_limit)}</td>
                <td className="sm">{lim(u.locations, g.location_limit)}</td>
                <td className="sm mut">{fmtDate(g.ends_on)}</td>
                <td></td>
              </tr>);
          })}
        </tbody></table>
        <p className="sm mut" style={{ marginTop: 12 }}>Plan changes apply immediately. No payment is taken: billing is a record only until a payment gateway is connected.</p>
      </div>
    </>
  );
}
