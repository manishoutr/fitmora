import { q } from '../../../../lib/db';
import { currentUser, can } from '../../../../lib/auth';
import { redirect } from 'next/navigation';
import InvoiceForm from './InvoiceForm';
export const dynamic = 'force-dynamic';
export default async function NewInvoice() {
  const u = await currentUser(); if (!u?.tenant_id) redirect('/login');
  if (!can(u, 'invoices')) redirect('/portal');
  const [members, plans, items, t] = await Promise.all([
    q(`SELECT id, full_name, member_number, phone FROM members WHERE tenant_id=$1 ORDER BY full_name`, [u.tenant_id]),
    q(`SELECT id, name, price, tax_pct FROM membership_plans WHERE tenant_id=$1 AND active ORDER BY price`, [u.tenant_id]),
    q(`SELECT id, name, description, unit, rate, tax_pct FROM items WHERE tenant_id=$1 AND active ORDER BY name`, [u.tenant_id]),
    q(`SELECT t.name, t.legal_name, t.gstin, t.address, b.display_name FROM tenants t LEFT JOIN tenant_branding b ON b.tenant_id=t.id WHERE t.id=$1`, [u.tenant_id]),
  ]);
  const tn = t.rows[0];
  return (
    <>
      <div className="pagehead"><h1>New invoice</h1></div>
      <InvoiceForm members={members.rows} plans={plans.rows} items={items.rows} tenant={{ display_name: tn.display_name || tn.legal_name || tn.name, address: tn.address || '', gstin: tn.gstin || '' }} />
    </>
  );
}
