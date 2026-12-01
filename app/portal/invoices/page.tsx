import { q } from '../../../lib/db';
import { currentUser, can } from '../../../lib/auth';
import { Pill } from '../../../lib/ui';
import { fmtDate, fmtINR } from '../../../lib/tenant';
import { redirect } from 'next/navigation';
import Link from 'next/link';
export const dynamic = 'force-dynamic';

const TABS: [string, string][] = [['all', 'All'], ['draft', 'Draft'], ['open', 'Unpaid'], ['overdue', 'Overdue'], ['partial', 'Partially paid'], ['paid', 'Paid'], ['void', 'Void']];

export default async function Invoices({ searchParams }: any) {
  const u = await currentUser(); if (!u?.tenant_id) redirect('/login');
  if (!can(u, 'invoices')) redirect('/portal');
  const sp = (await searchParams) || {};
  const tab = TABS.some(t => t[0] === sp.status) ? sp.status : 'all';
  const search = String(sp.q || '').trim();
  const all = (await q(`SELECT i.*, m.full_name, m.member_number,
      (i.status IN ('open','partial') AND i.due_on < current_date) AS overdue
    FROM invoices i JOIN members m ON m.id=i.member_id
    WHERE i.tenant_id=$1 ORDER BY i.issued_on DESC, i.created_at DESC LIMIT 200`, [u.tenant_id])).rows;
  const counts: any = { all: all.length };
  for (const t of TABS.slice(1)) counts[t[0]] = all.filter((i: any) => t[0] === 'overdue' ? i.overdue : i.status === t[0]).length;
  let inv = all.filter((i: any) => tab === 'all' ? true : tab === 'overdue' ? i.overdue : i.status === tab);
  if (search) inv = inv.filter((i: any) => (i.invoice_number + ' ' + i.full_name + ' ' + i.member_number).toLowerCase().includes(search.toLowerCase()));
  const live = all.filter((i: any) => ['open', 'partial'].includes(i.status));
  const outstanding = live.reduce((a: number, i: any) => a + Number(i.total) - Number(i.amount_paid), 0);
  const overdueAmt = all.filter((i: any) => i.overdue).reduce((a: number, i: any) => a + Number(i.total) - Number(i.amount_paid), 0);
  const paid30 = (await q(`SELECT coalesce(sum(amount),0) AS s FROM payments WHERE tenant_id=$1 AND status='succeeded' AND created_at >= now() - interval '30 days'`, [u.tenant_id])).rows[0].s;
  return (
    <>
      <div className="pagehead">
        <h1>Invoices</h1>
        <Link href="/portal/invoices/new" className="btn">+ New invoice</Link>
      </div>
      <div className="card" style={{ marginBottom: 16, padding: 0, overflow: 'hidden' }}>
        <div className="invstats">
          {[['Total outstanding', fmtINR(outstanding), 'var(--txt)'], ['Overdue', fmtINR(overdueAmt), overdueAmt > 0 ? 'var(--badtxt)' : 'var(--txt)'], ['Received, last 30 days', fmtINR(paid30), '#1E9E44']].map(([l, v, c], i) => (
            <div key={l} style={{ padding: '18px 22px', borderLeft: i ? '1px solid var(--line)' : 'none' }}>
              <div className="sm mut" style={{ textTransform: 'uppercase', fontSize: 12, letterSpacing: '.04em', fontWeight: 600 }}>{l}</div>
              <div style={{ fontSize: 22, fontWeight: 700, color: c as string, marginTop: 4 }}>{v}</div>
            </div>))}
        </div>
      </div>
      <div className="card" style={{ padding: 0 }}>
        <div style={{ display: 'flex', gap: 4, padding: '12px 16px 0', borderBottom: '1px solid var(--line)', flexWrap: 'wrap', alignItems: 'center' }}>
          {TABS.map(([k, l]) => (
            <Link key={k} href={'/portal/invoices?status=' + k + (search ? '&q=' + encodeURIComponent(search) : '')}
              style={{ padding: '8px 12px 10px', fontSize: 14, fontWeight: tab === k ? 700 : 500, color: tab === k ? 'var(--brand)' : 'var(--mut)', borderBottom: tab === k ? '2px solid var(--brand)' : '2px solid transparent', marginBottom: -1 }}>
              {l} <span style={{ fontSize: 12, opacity: .8 }}>{counts[k]}</span>
            </Link>))}
          <form style={{ marginLeft: 'auto', paddingBottom: 8 }} method="get">
            <input type="hidden" name="status" value={tab} />
            <input name="q" defaultValue={search} placeholder="Search invoice # or customer" style={{ width: 240, padding: '7px 12px', fontSize: 13, margin: 0 }} />
          </form>
        </div>
        <table className="tbl cards"><thead><tr><th>Date</th><th>Invoice #</th><th>Customer</th><th>Status</th><th>Due date</th><th style={{ textAlign: 'right' }}>Amount</th><th style={{ textAlign: 'right' }}>Balance due</th></tr></thead><tbody>
          {inv.map((i: any) => {
            const bal = Number(i.total) - Number(i.amount_paid);
            return (
              <tr key={i.id}>
                <td data-l="Date" className="sm mut">{fmtDate(i.issued_on)}</td>
                <td data-l="Invoice" className="sm"><Link href={'/portal/invoices/' + i.id} style={{ color: 'var(--brand)', fontWeight: 600 }}>{i.invoice_number}</Link></td>
                <td className="sm idcell">{i.full_name}<br /><span className="mut">{i.member_number}</span></td>
                <td data-l="Status">{i.overdue ? <span className="pill bad">overdue</span> : <Pill s={i.status} />}</td>
                <td data-l="Due date" className="sm mut">{fmtDate(i.due_on)}</td>
                <td data-l="Amount" className="sm" style={{ textAlign: 'right' }}>{fmtINR(i.total)}</td>
                <td data-l="Balance" className="sm" style={{ textAlign: 'right', fontWeight: 600 }}>{bal > 0 && !['void', 'draft'].includes(i.status) ? fmtINR(bal) : '-'}</td>
              </tr>);
          })}
          {inv.length === 0 && <tr><td colSpan={7} className="sm mut" style={{ padding: 30, textAlign: 'center' }}>No invoices here. <Link href="/portal/invoices/new" style={{ color: 'var(--brand)' }}>Create one</Link>.</td></tr>}
        </tbody></table>
      </div>
    </>
  );
}
