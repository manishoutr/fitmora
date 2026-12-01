import { q } from '../../lib/db';
import { currentUser } from '../../lib/auth';
import { Stat, Pill, Bars } from '../../lib/ui';
import { fmtINR, fmtDate } from '../../lib/tenant';
import { SubmitBtn } from '../../lib/submit';
import { redirect } from 'next/navigation';
export const dynamic = 'force-dynamic';
export default async function PortalHome({ searchParams }: any) {
  const u = await currentUser(); if (!u?.tenant_id) redirect('/login');
  const T = u.tenant_id;
  const range = ['today', '7d', '30d'].includes(searchParams?.range) ? searchParams.range : '30d';
  const rangeDays = range === 'today' ? 1 : range === '7d' ? 7 : 30;
  const rangeLabel = range === 'today' ? 'today' : `last ${rangeDays} days`;
  const sixAgo = new Date(); sixAgo.setMonth(sixAgo.getMonth() - 5); sixAgo.setDate(1);
  const [kpi, expiring, recent, att, revRows, attRows, gym] = await Promise.all([
    q(`SELECT
      (SELECT count(*) FROM members WHERE tenant_id=$1 AND status='active') AS active,
      (SELECT count(*) FROM members WHERE tenant_id=$1 AND joined_on >= date_trunc('month',current_date)) AS joined,
      (SELECT count(*) FROM member_subscriptions WHERE tenant_id=$1 AND status='active' AND ends_on BETWEEN current_date AND current_date+15) AS expiring,
      (SELECT coalesce(sum(amount),0) FROM payments WHERE tenant_id=$1 AND status='succeeded' AND created_at >= date_trunc('month',current_date)) AS collected,
      (SELECT coalesce(sum(total-amount_paid),0) FROM invoices WHERE tenant_id=$1 AND status IN ('open','partial')) AS dues,
      (SELECT count(*) FROM attendance_events WHERE tenant_id=$1 AND kind='check_in' AND result='ok' AND at::date=current_date) AS checkins,
      (SELECT coalesce(sum(amount),0) FROM payments WHERE tenant_id=$1 AND status='succeeded' AND created_at >= now() - make_interval(days => $2)) AS collected_range,
      (SELECT coalesce(sum(amount),0) FROM payments WHERE tenant_id=$1 AND status='succeeded' AND created_at >= now() - 2 * make_interval(days => $2) AND created_at < now() - make_interval(days => $2)) AS collected_prev,
      (SELECT count(*) FROM members WHERE tenant_id=$1 AND joined_on >= current_date - make_interval(days => $2)) AS new_range,
      (SELECT count(*) FROM subscription_events se JOIN member_subscriptions s2 ON s2.id=se.subscription_id
        WHERE s2.tenant_id=$1 AND se.kind='created' AND se.at >= now() - make_interval(days => $2)
          AND EXISTS (SELECT 1 FROM member_subscriptions x WHERE x.member_id=s2.member_id AND x.created_at < se.at)) AS renewals_range,
      (SELECT count(*) FROM member_subscriptions s3 WHERE s3.tenant_id=$1 AND s3.ends_on BETWEEN current_date - make_interval(days => $2) AND current_date
        AND NOT EXISTS (SELECT 1 FROM member_subscriptions y WHERE y.member_id=s3.member_id AND y.status='active' AND y.ends_on > current_date)) AS churned_range,
      (SELECT coalesce(sum(amount),0) FROM payments WHERE tenant_id=$1 AND status='succeeded' AND created_at::date=current_date) AS collected_today,
      (SELECT count(*) FROM members WHERE tenant_id=$1 AND joined_on = current_date) AS new_today,
      (SELECT count(*) FROM member_subscriptions WHERE tenant_id=$1 AND status='active' AND ends_on BETWEEN current_date AND current_date+7) AS renew_due_7d,
      (SELECT count(*) FROM invoices WHERE tenant_id=$1 AND status IN ('open','partial')) AS open_invoices,
      (SELECT count(*) FROM invoices WHERE tenant_id=$1 AND status IN ('open','partial') AND due_on < current_date) AS overdue_invoices,
      (SELECT count(*) FROM members WHERE tenant_id=$1 AND status='active' AND EXISTS (SELECT 1 FROM invoices i WHERE i.member_id=members.id AND i.status IN ('open','partial'))) AS members_with_dues,
      (SELECT count(*) FROM member_subscriptions WHERE tenant_id=$1 AND status='frozen') AS frozen`, [T, rangeDays]),
    q(`SELECT m.full_name, m.member_number, m.id AS member_id, s.ends_on, s.status FROM member_subscriptions s JOIN members m ON m.id=s.member_id
       WHERE s.tenant_id=$1 AND s.status IN ('active','frozen') AND s.ends_on >= current_date ORDER BY s.ends_on LIMIT 8`, [T]),
    q(`SELECT p.amount, p.method, p.created_at, m.full_name FROM payments p JOIN members m ON m.id=p.member_id WHERE p.tenant_id=$1 AND p.status='succeeded' ORDER BY p.created_at DESC LIMIT 8`, [T]),
    q(`SELECT a.at, a.result, m.full_name FROM attendance_events a JOIN members m ON m.id=a.member_id WHERE a.tenant_id=$1 ORDER BY a.at DESC LIMIT 8`, [T]),
    q(`SELECT to_char(date_trunc('month', created_at), 'Mon') AS m, date_trunc('month', created_at) AS mo, sum(amount) AS v
       FROM payments WHERE tenant_id=$1 AND status='succeeded' AND created_at >= $2 GROUP BY 1, 2 ORDER BY 2`, [T, sixAgo.toISOString()]),
    q(`SELECT to_char(at::date, 'DD Mon') AS d, at::date AS dd, count(*) AS v FROM attendance_events
       WHERE tenant_id=$1 AND kind='check_in' AND result='ok' AND at::date > current_date - 14 GROUP BY 1, 2 ORDER BY 2`, [T]),
    q(`SELECT t.name FROM tenants t WHERE t.id=$1`, [T]),
  ]);
  const k = kpi.rows[0];
  const hour = Number(new Date().toLocaleString('en-GB', { timeZone: 'Asia/Kolkata', hour: '2-digit', hour12: false }));
  const greet = hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';
  const firstName = (u.full_name || '').split(' ')[0];
  const Delta = ({ cur, prev }: any) => {
    if (!prev) return null;
    const d = Math.round(((cur - prev) / prev) * 100);
    return <span className="sm" style={{ color: d >= 0 ? 'var(--ok)' : 'var(--bad)', fontWeight: 700, fontSize: 13 }}>{d >= 0 ? '▲' : '▼'} {Math.abs(d)}%</span>;
  };
  const months: { label: string; value: number }[] = [];
  for (let i = 5; i >= 0; i--) {
    const d = new Date(); d.setMonth(d.getMonth() - i);
    const lbl = d.toLocaleDateString('en-IN', { month: 'short' });
    const hit = revRows.rows.find((r: any) => r.m === lbl && new Date(r.mo).getFullYear() === d.getFullYear());
    months.push({ label: lbl, value: Number(hit?.v || 0) });
  }
  const days: { label: string; value: number }[] = [];
  for (let i = 13; i >= 0; i--) {
    const d = new Date(); d.setDate(d.getDate() - i);
    const iso = d.toISOString().slice(0, 10);
    const hit = attRows.rows.find((r: any) => new Date(r.dd).toISOString().slice(0, 10) === iso);
    days.push({ label: d.getDate() + '', value: Number(hit?.v || 0) });
  }
  const Attention = ({ n, label, sub, href, tone }: any) => (
    <a href={href} className="card attn" style={{ display: 'block', borderLeft: `4px solid ${tone}` }}>
      <div style={{ fontSize: 26, fontWeight: 800, letterSpacing: '-.5px', color: tone }}>{n}</div>
      <div style={{ fontWeight: 700, marginTop: 2 }}>{label}</div>
      <div className="sm mut" style={{ marginTop: 2 }}>{sub}</div>
    </a>
  );
  return (
    <>
      <div className="pagehead" style={{ alignItems: 'flex-end' }}>
        <div>
          <h1>{greet}, {firstName}</h1>
          <div className="mut sm" style={{ marginTop: 4 }}>{gym.rows[0]?.name} · {fmtDate(new Date())} · {k.checkins} checked in today</div>
        </div>
        <a className="btn sm" href="/portal/reception">Open reception</a>
      </div>

      <div className="grid c4" style={{ marginBottom: 20 }}>
        <Stat v={fmtINR(k.collected_today)} l="Collected today" />
        <Stat v={k.checkins} l="Check-ins today" />
        <Stat v={k.new_today} l="New members today" />
        <Stat v={k.renew_due_7d} l="Renewals due, 7 days" />
      </div>

      <h3 style={{ margin: '4px 0 12px' }}>Needs attention</h3>
      <div className="grid c3" style={{ marginBottom: 24 }}>
        <Attention n={fmtINR(k.dues)} label="Dues to collect" sub={`${k.members_with_dues} member${k.members_with_dues == 1 ? '' : 's'} with unpaid invoices`} href="/portal/members?status=dues" tone={Number(k.dues) > 0 ? "var(--warn)" : "var(--mut)"} />
        <Attention n={k.expiring} label="Memberships expiring" sub="within 15 days - renew before they lapse" href="/portal/members?status=expiring" tone={k.expiring > 0 ? "var(--brand)" : "var(--mut)"} />
        <Attention n={k.overdue_invoices} label="Overdue invoices" sub={`${k.open_invoices} open invoices in total`} href="/portal/invoices?status=overdue" tone={k.overdue_invoices > 0 ? "var(--bad)" : "var(--mut)"} />
      </div>

      <h3 style={{ margin: '4px 0 12px' }}>Quick actions</h3>
      <div className="qa" style={{ marginBottom: 24 }}>
        <a href="/portal/members/new">+ New member</a>
        <a href="/portal/members#sell">Sell membership</a>
        <a href="/portal/invoices?status=open">Collect payment</a>
        <a href="/portal/invoices/new">Generate invoice</a>
        <a href="/portal/reception">Check in member</a>
        <a href="/portal/classes">Schedule a class</a>
      </div>

      <div className="row" style={{ justifyContent: 'space-between', margin: '4px 0 12px', flexWrap: 'wrap', gap: 10 }}>
        <h3 style={{ margin: 0 }}>Trends</h3>
        <div className="qa" style={{ margin: 0 }}>
          {[['today', 'Today'], ['7d', '7 days'], ['30d', '30 days']].map(([v, l]) =>
            <a key={v} href={'/portal?range=' + v} style={range === v ? { borderColor: 'var(--brand)', color: 'var(--brand)', fontWeight: 700 } : {}}>{l}</a>)}
        </div>
      </div>
      <div className="grid c5" style={{ marginBottom: 20, gap: 16 }}>
        <Stat v={k.active} l="Active members" />
        <Stat v={<>{fmtINR(k.collected_range)} <Delta cur={Number(k.collected_range)} prev={Number(k.collected_prev)} /></>} l={'Collected, ' + rangeLabel} />
        <Stat v={k.new_range} l={'New members, ' + rangeLabel} />
        <Stat v={k.renewals_range} l={'Renewals, ' + rangeLabel} />
        <Stat v={k.churned_range} l={'Lapsed, ' + rangeLabel} />
      </div>
      <div className="grid c2" style={{ marginBottom: 20 }}>
        <div className="card"><h3 style={{ marginBottom: 4 }}>Revenue, last 6 months</h3>
          <div className="sm mut" style={{ marginBottom: 10 }}>Collected: {fmtINR(k.collected)} this month</div>
          <Bars points={months} money /></div>
        <div className="card"><h3 style={{ marginBottom: 4 }}>Check-ins, last 14 days</h3>
          <div className="sm mut" style={{ marginBottom: 10 }}>{k.checkins} today</div>
          <Bars points={days} color="var(--ok)" /></div>
      </div>
      <div className="grid c3">
        <div className="card"><h3 style={{ marginBottom: 12 }}>Expiring memberships</h3>
          <table className="tbl cards"><tbody>
            {expiring.rows.map((r: any) => <tr key={r.member_number}><td className="idcell">{r.full_name}<br /><span className="mut sm">{r.member_number}</span></td><td data-l="Status"><Pill s={r.status} /></td><td data-l="Ends" className="sm mut">{fmtDate(r.ends_on)}</td>
              <td data-l=""><a className="btn sec sm" href={'/portal/members/' + r.member_id + '/renew'}>Renew</a></td></tr>)}
          </tbody></table></div>
        <div className="card"><h3 style={{ marginBottom: 12 }}>Recent payments</h3>
          <table className="tbl cards"><tbody>
            {recent.rows.map((r: any, i: number) => <tr key={i}><td className="idcell">{r.full_name}</td><td data-l="Mode" className="sm mut">{r.method}</td><td data-l="Amount">{fmtINR(r.amount)}</td></tr>)}
          </tbody></table></div>
        <div className="card"><h3 style={{ marginBottom: 12 }}>Attendance feed</h3>
          <table className="tbl cards"><tbody>
            {att.rows.map((r: any, i: number) => <tr key={i}><td className="idcell">{r.full_name}</td><td data-l="Result"><Pill s={r.result} /></td><td data-l="Time" className="sm mut">{new Date(r.at).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}</td></tr>)}
          </tbody></table></div>
      </div>
    </>
  );
}
