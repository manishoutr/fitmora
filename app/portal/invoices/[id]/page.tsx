import { currentUser, can } from '../../../../lib/auth';
import { loadInvoice } from '../../../../lib/invoice-data';
import { Pill } from '../../../../lib/ui';
import { fmtDate, fmtINR } from '../../../../lib/tenant';
import { recordPayment, sendInvoice, voidInvoice, issueCreditNote } from '../../actions';
import { SubmitBtn } from '../../../../lib/submit';
import { redirect } from 'next/navigation';
import Link from 'next/link';
export const dynamic = 'force-dynamic';

export default async function InvoiceDetail({ params, searchParams }: any) {
  const u = await currentUser(); if (!u?.tenant_id) redirect('/login');
  if (!can(u, 'invoices')) redirect('/portal');
  const { id } = await params;
  const sp = (await searchParams) || {};
  const d = await loadInvoice(u.tenant_id, id);
  if (!d) redirect('/portal/invoices');
  const { inv, lines, pays, tenant } = d;
  const { q } = await import('../../../../lib/db');
  const credits = (await q('SELECT * FROM credit_notes WHERE invoice_id=$1 ORDER BY created_at DESC', [inv.id])).rows;
  const refunded = credits.reduce((n: number, c: any) => n + Number(c.amount), 0);
  const bal = Number(inv.total) - Number(inv.amount_paid);
  const canPay = ['open', 'partial'].includes(inv.status) && bal > 0;
  const refundable = Math.round((Number(inv.amount_paid)) * 100) / 100;
  const canRefund = inv.status !== 'void' && refundable > 0;
  const R = (l: any, v: any, s?: any) => <div style={{ display: 'flex', justifyContent: 'space-between', padding: '3px 0', ...s }}><span>{l}</span><span>{v}</span></div>;
  return (
    <>
      {(sp.welcome || sp.renewed) && (
        <div className="card" style={{ borderLeft: '4px solid var(--ok)', marginBottom: 18, background: '#F2FBF4' }}>
          <div style={{ fontWeight: 800, fontSize: 17, color: 'var(--ok)' }}>{sp.welcome ? 'Member added' + (inv.status === 'paid' ? ' and payment recorded' : '') : 'Membership renewed' + (inv.status === 'paid' ? ' and payment recorded' : '')}</div>
          <div className="sm" style={{ marginTop: 4 }}>{inv.status === 'paid' ? 'Membership is active. ' : 'Invoice is open - collect payment when ready. '}Next steps:</div>
          <div className="qa" style={{ marginTop: 10 }}>
            <a href={'/portal/members/' + inv.member_id}>View member</a>
            <a href={`/api/portal/invoices/${inv.id}/pdf`} target="_blank">Download receipt</a>
            <a href="/portal">Back to dashboard</a>
          </div>
        </div>)}
      <div className="pagehead">
        <div>
          <Link href="/portal/invoices" className="sm" style={{ color: 'var(--brand)' }}>All invoices</Link>
          <h1 style={{ marginTop: 4 }}>{inv.invoice_number} {inv.overdue ? <span className="pill bad" style={{ fontSize: 15 }}>overdue</span> : <span style={{ fontSize: 15 }}><Pill s={inv.status} /></span>}</h1>
        </div>
        <div className="row" style={{ gap: 8 }}>
          {inv.status === 'draft' && <form action={sendInvoice}><input type="hidden" name="invoice_id" value={inv.id} /><button className="btn">Mark as sent</button></form>}
          {['open', 'partial'].includes(inv.status) && <form action={sendInvoice}><input type="hidden" name="invoice_id" value={inv.id} /><button className="btn sec">{inv.sent_at ? 'Resend' : 'Send'}</button></form>}
          <a className="btn sec" href={`/api/portal/invoices/${inv.id}/pdf`} target="_blank">Download PDF</a>
          {!['void', 'paid'].includes(inv.status) && Number(inv.amount_paid) === 0 && <form action={voidInvoice}><input type="hidden" name="invoice_id" value={inv.id} /><button className="btn sec" style={{ color: '#E52D22' }}>Void</button></form>}
        </div>
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0,1fr) 320px', gap: 20, alignItems: 'start' }}>
        <div style={{ background: '#fff', borderRadius: 4, boxShadow: '0 2px 14px rgba(0,0,0,.12)', padding: 36, fontSize: 13.5 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between' }}>
            <div><div style={{ fontWeight: 800, fontSize: 18, color: 'var(--brand)' }}>{tenant.name}</div>
              <div className="mut sm" style={{ whiteSpace: 'pre-line', marginTop: 4 }}>{tenant.address}{tenant.gstin ? `\nGSTIN ${tenant.gstin}` : ''}</div></div>
            <div style={{ textAlign: 'right' }}><div style={{ fontSize: 28, fontWeight: 300, letterSpacing: '.08em' }}>INVOICE</div><div className="mut"># {inv.invoice_number}</div>
              <div style={{ marginTop: 8 }} className="sm mut">Balance due</div><div style={{ fontSize: 22, fontWeight: 700 }}>{fmtINR(bal)}</div></div>
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 28 }}>
            <div><div className="mut sm">Bill to</div><b>{inv.full_name}</b><div className="mut sm">{inv.member_number} {inv.phone ? '· ' + inv.phone : ''}</div></div>
            <div style={{ textAlign: 'right' }} className="sm"><div>Invoice date: {fmtDate(inv.issued_on)}</div><div>Due date: {fmtDate(inv.due_on)}</div></div>
          </div>
          <table style={{ width: '100%', marginTop: 24, borderCollapse: 'collapse' }}>
            <thead><tr style={{ background: '#3C3C43', color: '#fff', textAlign: 'left', fontSize: 12 }}><th style={{ padding: 8 }}>Item</th><th>Qty</th><th>Rate</th><th>GST</th><th style={{ textAlign: 'right', paddingRight: 8 }}>Amount</th></tr></thead>
            <tbody>{lines.map((l: any) => <tr key={l.id} style={{ borderBottom: '1px solid #eee' }}><td style={{ padding: 8 }}>{l.description}</td><td>{Number(l.qty)}</td><td>{fmtINR(l.unit_price)}</td><td>{Number(l.tax_pct)}%</td><td style={{ textAlign: 'right', paddingRight: 8 }}>{fmtINR(l.amount)}</td></tr>)}</tbody>
          </table>
          <div style={{ marginLeft: 'auto', width: 260, marginTop: 16 }}>
            {R('Sub total', fmtINR(inv.subtotal))}
            {Number(inv.discount) > 0 && R('Discount', '- ' + fmtINR(inv.discount))}
            {R('GST', fmtINR(inv.tax))}
            {R(<b>Total</b>, <b>{fmtINR(inv.total)}</b>, { background: '#F2F2F7', padding: '7px 8px', marginTop: 6 })}
            {Number(inv.amount_paid) > 0 && R('Payment made', '(-) ' + fmtINR(inv.amount_paid), { color: '#1E9E44', padding: '5px 8px' })}
            {R(<b>Balance due</b>, <b>{fmtINR(bal)}</b>, { padding: '5px 8px' })}
          </div>
          {inv.notes && <div style={{ marginTop: 28 }}><div className="mut sm">Notes</div>{inv.notes}</div>}
        </div>
        <div style={{ display: 'grid', gap: 16 }}>
          {canPay && (
            <div className="card">
              <h3>Record payment</h3>
              <form action={recordPayment}><input type="hidden" name="idempotency_key" value={crypto.randomUUID()} />
                <input type="hidden" name="invoice_id" value={inv.id} />
                <label>Amount received (Rs)</label><input name="amount" type="number" step="0.01" min="1" max={bal} defaultValue={bal} required />
                <label>Payment mode</label>
                <select name="method"><option value="cash">Cash</option><option value="upi">UPI</option><option value="card">Card</option><option value="bank_transfer">Bank transfer</option></select>
                <SubmitBtn className="btn" style={{ marginTop: 14, width: '100%' }} busy="Saving…">Save payment</SubmitBtn>
                <p className="sm mut" style={{ marginTop: 8 }}>Enter less than {fmtINR(bal)} to record a partial payment.</p>
              </form>
            </div>)}
          {canRefund && (
            <div className="card">
              <h3>Issue refund</h3>
              <form action={issueCreditNote}>
                <input type="hidden" name="invoice_id" value={inv.id} />
                <label>Refund amount (Rs)</label><input name="amount" type="number" step="0.01" min="1" max={refundable} defaultValue={refundable} required />
                <label>Reason</label><input name="reason" placeholder="e.g. member cancelled in cooling-off period" />
                <button className="btn sec" style={{ marginTop: 14, width: '100%', color: '#E52D22' }}>Issue refund (credit note)</button>
                <p className="sm mut" style={{ marginTop: 8 }}>Creates a credit note and reduces the amount received on this invoice. Refund the member by the same mode they paid.</p>
              </form>
            </div>)}
          <div className="card">
            <h3>Payments received</h3>
            {credits.length > 0 && (
              <div style={{ marginBottom: 10 }}>
                {credits.map((c: any) => (
                  <div key={c.id} className="row" style={{ justifyContent: 'space-between', padding: '8px 0', borderBottom: '1px solid var(--line)' }}>
                    <div><b className="sm" style={{ color: '#E52D22' }}>- {fmtINR(c.amount)}</b><div className="sm mut">credit note{c.reason ? ' - ' + c.reason : ''}</div></div>
                    <span className="sm mut">{fmtDate(c.created_at)}</span>
                  </div>))}
              </div>)}
            {pays.length === 0 && <p className="sm mut">No payments yet.</p>}
            {pays.map((p: any, i: number) => (
              <div key={i} style={{ display: 'flex', justifyContent: 'space-between', padding: '8px 0', borderBottom: '1px solid var(--line)' }}>
                <div><b className="sm">{fmtINR(p.amount)}</b><div className="sm mut">{String(p.method).replace('_', ' ')}</div></div>
                <span className="sm mut">{fmtDate(p.created_at)}</span>
              </div>))}
          </div>
          <div className="card">
            <h3>Activity</h3>
            <p className="sm">Created {fmtDate(inv.created_at)}</p>
            <p className="sm">{inv.sent_at ? 'Sent ' + fmtDate(inv.sent_at) : 'Not sent yet'}</p>
          </div>
        </div>
      </div>
    </>
  );
}
