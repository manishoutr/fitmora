import { NextRequest, NextResponse } from 'next/server';
import { q } from '../../../../lib/db';
import { currentUser, can } from '../../../../lib/auth';

// CSV exports for the reports page. Staff with reports permission only.
export async function GET(req: NextRequest) {
  const u = await currentUser();
  if (!u || !u.tenant_id || !can(u, 'reports')) return NextResponse.json({ error: 'forbidden' }, { status: 403 });
  const what = req.nextUrl.searchParams.get('what') || 'payments';
  const esc = (v: any) => { const s = String(v ?? ''); return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
  let header: string[] = [];
  let rows: any[][] = [];
  let name = what;
  if (what === 'payments') {
    header = ['date', 'member', 'method', 'amount', 'status', 'invoices'];
    const r = await q(`SELECT p.created_at, m.full_name, p.method, p.amount, p.status,
        (SELECT string_agg(i.invoice_number, ' ') FROM payment_allocations a JOIN invoices i ON i.id=a.invoice_id WHERE a.payment_id=p.id) AS inv
      FROM payments p JOIN members m ON m.id=p.member_id WHERE p.tenant_id=$1 ORDER BY p.created_at DESC LIMIT 5000`, [u.tenant_id]);
    rows = r.rows.map((x: any) => [new Date(x.created_at).toISOString().slice(0, 10), x.full_name, x.method, x.amount, x.status, x.inv || '']);
  } else if (what === 'dues') {
    name = 'outstanding-dues';
    header = ['member', 'member_number', 'phone', 'invoice', 'total', 'paid', 'balance', 'due_on'];
    const r = await q(`SELECT m.full_name, m.member_number, m.phone, i.invoice_number, i.total, i.amount_paid, i.due_on
      FROM invoices i JOIN members m ON m.id=i.member_id WHERE i.tenant_id=$1 AND i.status IN ('open','partial') ORDER BY i.due_on`, [u.tenant_id]);
    rows = r.rows.map((x: any) => [x.full_name, x.member_number, x.phone || '', x.invoice_number, x.total, x.amount_paid, Math.round((Number(x.total) - Number(x.amount_paid)) * 100) / 100, x.due_on]);
  } else if (what === 'tax') {
    header = ['month', 'invoices', 'billed', 'gst'];
    const r = await q(`SELECT to_char(issued_on, 'YYYY-MM') AS m, count(*) AS n, sum(total) AS total, sum(tax) AS tax
      FROM invoices WHERE tenant_id=$1 AND status IN ('open','partial','paid') GROUP BY 1 ORDER BY 1 DESC`, [u.tenant_id]);
    rows = r.rows.map((x: any) => [x.m, x.n, x.total, x.tax]);
  } else {
    return NextResponse.json({ error: 'unknown export' }, { status: 400 });
  }
  const csv = [header, ...rows].map((r) => r.map(esc).join(',')).join('\n') + '\n';
  return new NextResponse(csv, { headers: { 'content-type': 'text/csv', 'content-disposition': `attachment; filename="${name}.csv"` } });
}
