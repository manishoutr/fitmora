import { q } from '../../lib/db';
import { Stat, Pill } from '../../lib/ui';
import { fmtINR, fmtDate } from '../../lib/tenant';
import { createTenant, setTenantStatus } from './actions';
export const dynamic = 'force-dynamic';
export default async function AdminHome() {
  const [t, plans, counts, mrr] = await Promise.all([
    q(`SELECT t.*, b.display_name, b.primary_color, sp.name AS plan_name,
        (SELECT count(*) FROM users u WHERE u.tenant_id=t.id AND u.role='member') AS members
       FROM tenants t LEFT JOIN tenant_branding b ON b.tenant_id=t.id
       LEFT JOIN tenant_subscriptions ts ON ts.tenant_id=t.id AND ts.status='active'
       LEFT JOIN saas_plans sp ON sp.id=ts.saas_plan_id ORDER BY t.created_at DESC`),
    q('SELECT id,name FROM saas_plans WHERE active ORDER BY annual_price'),
    q(`SELECT (SELECT count(*) FROM tenants) AS tenants, (SELECT count(*) FROM leads WHERE status='New') AS new_leads,
        (SELECT count(*) FROM members) AS members`),
    q(`SELECT coalesce(sum(CASE WHEN ts.billing_cycle='monthly' THEN sp.monthly_price*12 ELSE sp.annual_price END),0) AS arr FROM tenant_subscriptions ts JOIN saas_plans sp ON sp.id=ts.saas_plan_id WHERE ts.status='active'`),
  ]);
  const c = counts.rows[0];
  const byPlan = (await q(`SELECT sp.name, count(*) AS n FROM tenant_subscriptions ts JOIN saas_plans sp ON sp.id=ts.saas_plan_id WHERE ts.status='active' GROUP BY sp.name, sp.annual_price ORDER BY sp.annual_price`)).rows;
  const byStatus = (await q(`SELECT status, count(*) AS n FROM tenants GROUP BY status ORDER BY status`)).rows;
  const [openInv, openTix] = await Promise.all([
    q(`SELECT coalesce(sum(total),0) AS total, count(*) AS n FROM saas_invoices WHERE status='open'`),
    q(`SELECT count(*) AS n FROM support_tickets WHERE status='open'`),
  ]);
  const monthly = byPlan;
  return (
    <>
      <div className="pagehead"><h1>Platform dashboard</h1></div>
      <div className="grid c4" style={{ marginBottom: 20 }}>
        <Stat v={c.tenants} l="Gyms on platform" /><Stat v={c.members} l="Total members" />
        <Stat v={fmtINR(mrr.rows[0].arr)} l="Contracted ARR" /><Stat v={c.new_leads} l="New leads" />
      </div>
      <div className="grid c4" style={{ marginBottom: 20 }}>
        <div className="card"><div className="mut sm">Gyms by plan</div>{monthly.map((r: any) => <div key={r.name} className="row" style={{ justifyContent: 'space-between', padding: '3px 0' }}><span className="sm">{r.name}</span><b className="sm">{r.n}</b></div>)}</div>
        <div className="card"><div className="mut sm">Gyms by status</div>{byStatus.map((r: any) => <div key={r.status} className="row" style={{ justifyContent: 'space-between', padding: '3px 0' }}><span className="sm">{r.status}</span><b className="sm">{r.n}</b></div>)}</div>
        <Stat v={fmtINR(openInv.rows[0].total)} l={`Open SaaS invoices (${openInv.rows[0].n})`} />
        <Stat v={openTix.rows[0].n} l="Open support tickets" />
      </div>
      <div className="grid c2">
        <div className="card">
          <h3 style={{ marginBottom: 14 }}>Tenants</h3>
          <table className="tbl"><thead><tr><th>Gym</th><th>Plan</th><th>Members</th><th>Status</th><th></th></tr></thead><tbody>
            {t.rows.map((g: any) => (
              <tr key={g.id}>
                <td><span className="badge" style={{ background: g.primary_color + '33', borderColor: g.primary_color }}>{g.slug}</span> {g.display_name || g.name}</td>
                <td className="mut">{g.plan_name}</td><td>{g.members}</td><td><Pill s={g.status} /></td>
                <td><form action={setTenantStatus} className="row">
                  <input type="hidden" name="tenant_id" value={g.id} />
                  <select name="status" defaultValue={g.status} style={{ width: 120, padding: '5px 8px' }}>
                    {['trial','active','past_due','suspended','cancelled'].map(s => <option key={s}>{s}</option>)}
                  </select><button className="btn sec sm">Set</button></form></td>
              </tr>))}
          </tbody></table>
        </div>
        <div className="card">
          <h3>Onboard a gym</h3>
          <form action={createTenant}>
            <label>Gym name</label><input name="name" required placeholder="Iron Paradise Gym" />
            <label>Slug (subdomain-safe)</label><input name="slug" required placeholder="iron-paradise" />
            <div className="grid c2">
              <div><label>Brand colour</label><input name="primary_color" type="color" defaultValue="#E8442E" style={{ height: 42, padding: 4 }} /></div>
              <div><label>Accent</label><input name="accent_color" type="color" defaultValue="#FFB800" style={{ height: 42, padding: 4 }} /></div>
            </div>
            <label>SaaS plan</label>
            <select name="plan_id">{plans.rows.map((p: any) => <option key={p.id} value={p.id}>{p.name}</option>)}</select>
            <label>Owner name</label><input name="owner_name" required />
            <label>Owner email (login)</label><input name="owner_email" type="email" required />
            <label>Owner password</label><input name="owner_password" placeholder="leave blank to auto-generate" />
            <button className="btn" style={{ marginTop: 16 }}>Create tenant</button>
          </form>
        </div>
      </div>
    </>
  );
}
