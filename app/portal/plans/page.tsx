import { q } from '../../../lib/db';
import { currentUser, can } from '../../../lib/auth';
import { Pill } from '../../../lib/ui';
import { fmtINR } from '../../../lib/tenant';
import { redirect } from 'next/navigation';
import { addPlan, archivePlan } from '../actions';
export const dynamic = 'force-dynamic';
export default async function Plans() {
  const u = await currentUser(); if (!u?.tenant_id) redirect('/login');
  if (!can(u, 'plans')) redirect('/portal');
  const plans = (await q(`SELECT p.*, (SELECT count(*) FROM member_subscriptions s WHERE s.plan_id=p.id AND s.status='active') AS subs
    FROM membership_plans p WHERE p.tenant_id=$1 ORDER BY p.duration_days`, [u.tenant_id])).rows;
  return (
    <>
      <div className="pagehead"><h1>Membership plans</h1></div>
      <div className="grid c3" style={{ gridTemplateColumns: '1fr 1fr 340px' }}>
        {plans.map((p: any) => (
          <div className="card" key={p.id}>
            <div className="row" style={{ justifyContent: 'space-between' }}><h3>{p.name}</h3><Pill s={p.active ? 'active' : 'archived'} /></div>
            <div className="price">{fmtINR(p.price)}</div>
            <p>{p.duration_days} days - GST {p.tax_pct}% - joining fee {fmtINR(p.joining_fee)}</p>
            <p className="sm mut" style={{ marginTop: 6 }}>{p.subs} active subscriptions</p>
            {p.active && <form action={archivePlan} style={{ marginTop: 12 }}><input type="hidden" name="plan_id" value={p.id} /><button className="btn sec sm">Archive</button></form>}
          </div>))}
        <div className="card">
          <h3>New plan</h3>
          <form action={addPlan}>
            <label>Name</label><input name="name" required placeholder="Monthly" />
            <label>Duration (days)</label><input name="duration_days" type="number" required placeholder="30" />
            <label>Price (Rs)</label><input name="price" type="number" step="0.01" required />
            <label>GST %</label><input name="tax_pct" type="number" step="0.01" defaultValue="18" />
            <label>Joining fee (Rs)</label><input name="joining_fee" type="number" step="0.01" defaultValue="0" />
            <button className="btn" style={{ marginTop: 14 }}>Create plan</button>
          </form>
        </div>
      </div>
    </>
  );
}
