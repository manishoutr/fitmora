import { q } from '../../../lib/db';
import { fmtINR, fmtDate } from '../../../lib/tenant';
import { Pill } from '../../../lib/ui';
import { generateSaasInvoice, markSaasInvoicePaid } from '../actions';
export const dynamic = 'force-dynamic';

export default async function AdminBilling() {
  const [invoices, gyms] = await Promise.all([
    q(`SELECT i.*, b.display_name FROM saas_invoices i JOIN tenants t ON t.id=i.tenant_id LEFT JOIN tenant_branding b ON b.tenant_id=t.id ORDER BY i.created_at DESC LIMIT 100`),
    q(`SELECT t.id, b.display_name, t.name, sp.name AS plan, ts.billing_cycle
       FROM tenants t LEFT JOIN tenant_branding b ON b.tenant_id=t.id
       JOIN tenant_subscriptions ts ON ts.tenant_id=t.id AND ts.status='active'
       JOIN saas_plans sp ON sp.id=ts.saas_plan_id ORDER BY t.created_at`),
  ]);
  const open = invoices.rows.filter((i: any) => i.status === 'open').reduce((s: number, i: any) => s + Number(i.total), 0);
  return (
    <>
      <div className="pagehead"><h1>Subscription invoices</h1><span className="mut sm">What gyms owe FITMORA. {fmtINR(open)} open.</span></div>
      <div className="grid c2">
        <div className="card">
          <h3 style={{ marginBottom: 12 }}>Generate an invoice</h3>
          {gyms.rows.map((g: any) => (
            <div key={g.id} className="row" style={{ justifyContent: 'space-between', padding: '8px 0', borderBottom: '1px solid var(--line)' }}>
              <div><b className="sm">{g.display_name || g.name}</b><div className="sm mut">{g.plan} · {g.billing_cycle}</div></div>
              <form action={generateSaasInvoice}><input type="hidden" name="tenant_id" value={g.id} /><button className="btn sm sec" type="submit">Invoice now</button></form>
            </div>
          ))}
          <p className="sm mut" style={{ marginTop: 10 }}>Bills the active plan at its cycle price plus 18% GST. Scheduled auto-billing comes with the payment gateway.</p>
        </div>
        <div className="card">
          <h3 style={{ marginBottom: 12 }}>Invoices</h3>
          <table className="tbl"><thead><tr><th>Number</th><th>Gym</th><th>Total</th><th>Status</th><th></th></tr></thead><tbody>
            {invoices.rows.map((i: any) => <tr key={i.id}>
              <td className="sm">{i.invoice_number}<div className="mut sm">{fmtDate(i.created_at)}</div></td>
              <td className="sm">{i.display_name}</td>
              <td className="sm">{fmtINR(i.total)}</td>
              <td><Pill s={i.status} /></td>
              <td>{i.status === 'open' && <form action={markSaasInvoicePaid}><input type="hidden" name="invoice_id" value={i.id} /><button className="btn sm" type="submit">Mark paid</button></form>}</td>
            </tr>)}
            {invoices.rows.length === 0 && <tr><td className="sm mut" colSpan={5}>No invoices yet.</td></tr>}
          </tbody></table>
        </div>
      </div>
    </>
  );
}
