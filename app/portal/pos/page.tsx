import { q } from '../../../lib/db';
import { currentUser, can } from '../../../lib/auth';
import { redirect } from 'next/navigation';
import { hasFeature, tierFor } from '../../../lib/entitlements';
import { PosCart } from './pos-cart';
export const dynamic = 'force-dynamic';

export default async function Pos() {
  const u = await currentUser(); if (!u?.tenant_id || u.role === 'member') redirect('/login');
  if (!can(u, 'invoices')) redirect('/portal');
  if (!(await hasFeature(u.tenant_id, 'inventory_pos'))) {
    return (<><div className="pagehead"><h1>Point of sale</h1></div>
      <div className="card" style={{ textAlign: 'center', padding: 48 }}>
        <h3 style={{ marginTop: 8 }}>Not included in your plan</h3>
        <p style={{ marginTop: 6 }}>Inventory and counter billing are part of the {tierFor('inventory_pos')} plan. Ask your platform admin to upgrade your gym.</p>
      </div></>);
  }
  const [items, members] = await Promise.all([
    q(`SELECT id, name, unit, rate::float8, tax_pct::float8, track_stock, stock_qty FROM items WHERE tenant_id=$1 AND active ORDER BY name`, [u.tenant_id]),
    q(`SELECT id, full_name, member_number FROM members WHERE tenant_id=$1 AND status='active' AND member_number <> 'WALK-IN' ORDER BY full_name`, [u.tenant_id]),
  ]);
  return (
    <>
      <div className="pagehead"><h1>Point of sale</h1><span className="mut sm">Counter billing from the items library.</span></div>
      <PosCart items={items.rows} members={members.rows} />
    </>
  );
}
