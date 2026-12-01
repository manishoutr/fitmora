import { q } from '../../../lib/db';
import { currentUser, can } from '../../../lib/auth';
import { fmtINR } from '../../../lib/tenant';
import { redirect } from 'next/navigation';
import Link from 'next/link';
import { addExpense } from '../actions';
export const dynamic = 'force-dynamic';

const PERIODS: Record<string, { label: string; sql: string | null }> = {
  month: { label: 'This month', sql: `date_trunc('month', now())` },
  last: { label: 'Last month', sql: `date_trunc('month', now()) - interval '1 month'` },
  d30: { label: 'Last 30 days', sql: `now() - interval '30 days'` },
  all: { label: 'All time', sql: null },
};

export default async function Reports({ searchParams }: any) {
  const u = await currentUser(); if (!u?.tenant_id) redirect('/login');
  if (!can(u, 'reports')) redirect('/portal');
  const T = u.tenant_id;
  const sp = await searchParams;
  const period = PERIODS[sp?.period] ? sp.period : 'month';
  const from = PERIODS[period].sql;
  // Period bounds: "last month" also needs an upper bound.
  const payWhere = from ? (period === 'last'
    ? `AND created_at >= ${from} AND created_at < date_trunc('month', now())`
    : `AND created_at >= ${from}`) : '';
  const expWhere = from ? (period === 'last'
    ? `AND spent_on >= (${from})::date AND spent_on < date_trunc('month', now())::date`
    : `AND spent_on >= (${from})::date`) : '';

  const [revByMethod, revByPlan, att, retention, monthByMethod, refundsMonth, dues, daily, peak, expenses, expenseTotal, collected, refunds, taxRows] = await Promise.all([
    q(`SELECT method, count(*) AS n, sum(amount) AS total FROM payments WHERE tenant_id=$1 AND status='succeeded' GROUP BY method ORDER BY total DESC`, [T]),
    q(`SELECT s.plan_snapshot->>'name' AS plan, count(*) AS n, sum(i.total) AS total FROM member_subscriptions s JOIN invoices i ON i.subscription_id=s.id WHERE s.tenant_id=$1 GROUP BY 1 ORDER BY total DESC`, [T]),
    q(`SELECT at::date AS d, count(*) AS c FROM attendance_events WHERE tenant_id=$1 AND result='ok' AND at > now() - interval '14 days' GROUP BY 1 ORDER BY 1`, [T]),
    q(`SELECT status, count(*) AS c FROM member_subscriptions WHERE tenant_id=$1 GROUP BY status`, [T]),
    q(`SELECT method, count(*) AS n, sum(amount) AS total FROM payments WHERE tenant_id=$1 AND status='succeeded' AND created_at >= date_trunc('month', now()) GROUP BY method ORDER BY total DESC`, [T]),
    q(`SELECT coalesce(sum(amount),0) AS total, count(*) AS n FROM credit_notes WHERE tenant_id=$1 AND created_at >= date_trunc('month', now())`, [T]),
    q(`SELECT count(DISTINCT i.member_id) AS members, coalesce(sum(i.total - i.amount_paid),0) AS total FROM invoices i WHERE i.tenant_id=$1 AND i.status IN ('open','partial')`, [T]),
    q(`SELECT created_at::date AS d, sum(amount) AS total, count(*) AS n FROM payments WHERE tenant_id=$1 AND status='succeeded' AND created_at > now() - interval '14 days' GROUP BY 1 ORDER BY 1 DESC`, [T]),
    q(`SELECT extract(hour FROM at)::int AS h, count(*) AS c FROM attendance_events WHERE tenant_id=$1 AND result='ok' AND at > now() - interval '30 days' GROUP BY 1 ORDER BY 1`, [T]),
    q(`SELECT category, amount, note, spent_on FROM expenses WHERE tenant_id=$1 ${expWhere} ORDER BY spent_on DESC LIMIT 12`, [T]),
    q(`SELECT coalesce(sum(amount),0) AS total FROM expenses WHERE tenant_id=$1 ${expWhere}`, [T]),
    q(`SELECT coalesce(sum(amount),0) AS total FROM payments WHERE tenant_id=$1 AND status='succeeded' ${payWhere}`, [T]),
    q(`SELECT coalesce(sum(amount),0) AS total FROM credit_notes WHERE tenant_id=$1 ${payWhere}`, [T]),
    q(`SELECT to_char(issued_on, 'Mon YYYY') AS m, date_trunc('month', issued_on) AS mo, sum(tax) AS tax, sum(total) AS total FROM invoices WHERE tenant_id=$1 AND status IN ('open','partial','paid') GROUP BY 1,2 ORDER BY 2 DESC LIMIT 6`, [T]),
  ]);
  const max = Math.max(...att.rows.map((r: any) => Number(r.c)), 1);
  const peakMax = Math.max(...peak.rows.map((r: any) => Number(r.c)), 1);
  const pnl = Math.round((Number(collected.rows[0].total) - Number(refunds.rows[0].total) - Number(expenseTotal.rows[0].total)) * 100) / 100;
  const P = (path: string) => `/portal/reports?period=${period}${path}`;
  return (
    <>
      <div className="pagehead"><h1>Reports</h1><span className="mut sm">Every figure is computed from live records.</span></div>
      <div className="row" style={{ gap: 8, marginBottom: 16, flexWrap: 'wrap' }}>
        {Object.entries(PERIODS).map(([k, v]) => (
          <Link key={k} href={`/portal/reports?period=${k}`} className={`btn sm ${k === period ? '' : 'sec'}`}>{v.label}</Link>
        ))}
        <span style={{ flex: 1 }} />
        <a className="btn sm sec" href={`/portal/reports/export?what=payments&period=${period}`}>Payments CSV</a>
        <a className="btn sm sec" href="/portal/reports/export?what=dues">Dues CSV</a>
        <a className="btn sm sec" href="/portal/reports/export?what=tax">Tax CSV</a>
      </div>
      <div className="grid c3" style={{ marginBottom: 16 }}>
        <div className="card"><h3 className="sm mut" style={{ fontWeight: 600 }}>Profit and loss - {PERIODS[period].label.toLowerCase()}</h3>
          <div style={{ fontSize: 30, fontWeight: 800, marginTop: 6, color: pnl >= 0 ? '#1B7A38' : '#D70015' }}>{fmtINR(pnl)}</div>
          <p className="sm mut" style={{ marginTop: 6 }}>Collected {fmtINR(collected.rows[0].total)} - refunds {fmtINR(refunds.rows[0].total)} - expenses {fmtINR(expenseTotal.rows[0].total)}</p></div>
        <div className="card"><h3 className="sm mut" style={{ fontWeight: 600 }}>Outstanding dues</h3>
          <div style={{ fontSize: 30, fontWeight: 800, marginTop: 6 }}>{fmtINR(dues.rows[0].total)}</div>
          <p className="sm mut" style={{ marginTop: 6 }}>across {dues.rows[0].members} member{Number(dues.rows[0].members) === 1 ? '' : 's'} with open or partial invoices</p></div>
        <div className="card"><h3 className="sm mut" style={{ fontWeight: 600 }}>Collections this month</h3>
          <div style={{ fontSize: 30, fontWeight: 800, marginTop: 6 }}>{fmtINR(monthByMethod.rows.reduce((s: number, r: any) => s + Number(r.total), 0))}</div>
          <p className="sm mut" style={{ marginTop: 6 }}>Refunds this month: <b style={{ color: '#D70015' }}>{fmtINR(refundsMonth.rows[0].total)}</b> across {refundsMonth.rows[0].n} credit note{Number(refundsMonth.rows[0].n) === 1 ? '' : 's'}</p></div>
      </div>
      <div className="grid c2">
        <div className="card"><h3 style={{ marginBottom: 12 }}>Collections by method - {PERIODS[period].label.toLowerCase()}</h3>
          <table className="tbl"><thead><tr><th>Method</th><th>Payments</th><th>Collected</th></tr></thead><tbody>
            {(period === 'month' ? monthByMethod : revByMethod).rows.map((r: any) => <tr key={r.method}><td className="sm">{r.method}</td><td className="sm">{r.n}</td><td className="sm">{fmtINR(r.total)}</td></tr>)}
          </tbody></table></div>
        <div className="card"><h3 style={{ marginBottom: 12 }}>Daily collections, last 14 days</h3>
          <table className="tbl"><thead><tr><th>Day</th><th>Payments</th><th>Collected</th></tr></thead><tbody>
            {daily.rows.map((r: any) => <tr key={r.d}><td className="sm">{new Date(r.d).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}</td><td className="sm">{r.n}</td><td className="sm">{fmtINR(r.total)}</td></tr>)}
            {daily.rows.length === 0 && <tr><td className="sm mut" colSpan={3}>No collections in the last 14 days.</td></tr>}
          </tbody></table></div>
        <div className="card"><h3 style={{ marginBottom: 12 }}>Revenue by plan</h3>
          <table className="tbl"><thead><tr><th>Plan</th><th>Sold</th><th>Invoiced</th></tr></thead><tbody>
            {revByPlan.rows.map((r: any) => <tr key={r.plan}><td className="sm">{r.plan}</td><td className="sm">{r.n}</td><td className="sm">{fmtINR(r.total)}</td></tr>)}
          </tbody></table></div>
        <div className="card"><h3 style={{ marginBottom: 12 }}>GST collected by month</h3>
          <table className="tbl"><thead><tr><th>Month</th><th>Billed</th><th>GST</th></tr></thead><tbody>
            {taxRows.rows.map((r: any) => <tr key={r.m}><td className="sm">{r.m}</td><td className="sm">{fmtINR(r.total)}</td><td className="sm">{fmtINR(r.tax)}</td></tr>)}
          </tbody></table></div>
        <div className="card"><h3 style={{ marginBottom: 12 }}>Attendance, last 14 days</h3>
          <div className="row" style={{ alignItems: 'flex-end', height: 120, gap: 4 }}>
            {att.rows.map((r: any) => <div key={r.d} title={`${r.d}: ${r.c}`} style={{ flex: 1, background: 'var(--brand)', borderRadius: '4px 4px 0 0', height: `${(Number(r.c) / max) * 110 + 6}px`, opacity: .85 }}></div>)}
          </div>
          <p className="sm mut" style={{ marginTop: 8 }}>Daily successful check-ins.</p></div>
        <div className="card"><h3 style={{ marginBottom: 12 }}>Peak hours, last 30 days</h3>
          <div className="row" style={{ alignItems: 'flex-end', height: 120, gap: 2 }}>
            {peak.rows.map((r: any) => <div key={r.h} title={`${r.h}:00 - ${r.c}`} style={{ flex: 1, background: 'var(--brand)', borderRadius: '3px 3px 0 0', height: `${(Number(r.c) / peakMax) * 110 + 4}px`, opacity: .7 }}></div>)}
          </div>
          <p className="sm mut" style={{ marginTop: 8 }}>Check-ins by hour of day ({peak.rows.map((r: any) => r.h + ':00').join(', ')}).</p></div>
        <div className="card"><h3 style={{ marginBottom: 12 }}>Subscription states</h3>
          <table className="tbl"><tbody>
            {retention.rows.map((r: any) => <tr key={r.status}><td className="sm" style={{ textTransform: 'capitalize' }}>{r.status.replace(/_/g, ' ')}</td><td className="sm">{r.c}</td></tr>)}
          </tbody></table></div>
        <div className="card"><h3 style={{ marginBottom: 12 }}>Expenses - {PERIODS[period].label.toLowerCase()}</h3>
          <table className="tbl cards"><thead><tr><th>Date</th><th>Category</th><th>Note</th><th>Amount</th></tr></thead><tbody>
            {expenses.rows.map((e: any, i: number) => <tr key={i}><td data-l="Date" className="sm">{new Date(e.spent_on).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}</td><td data-l="Category" className="sm" style={{ textTransform: 'capitalize' }}>{e.category}</td><td data-l="Note" className="sm mut">{e.note || ''}</td><td data-l="Amount" className="sm">{fmtINR(e.amount)}</td></tr>)}
            {expenses.rows.length === 0 && <tr><td className="sm mut" colSpan={4}>No expenses recorded in this period.</td></tr>}
          </tbody></table>
          <form action={addExpense} style={{ marginTop: 12 }}>
            <div className="grid c4" style={{ gap: 12, alignItems: 'end' }}>
              <div><label>Category</label><input name="category" className="input" required /></div>
              <div><label>Amount (Rs)</label><input name="amount" className="input" type="number" min="1" step="0.01" required /></div>
              <div><label>Date</label><input name="spent_on" className="input" type="date" /></div>
              <div><label>Note</label><input name="note" className="input" /></div>
            </div>
            <button className="btn" type="submit" style={{ marginTop: 12 }}>Add expense</button>
          </form>
        </div>
      </div>
    </>
  );
}
