import { q } from '../../../lib/db';
import { currentUser, can } from '../../../lib/auth';
import { Pill } from '../../../lib/ui';
import { fmtDate, fmtINR } from '../../../lib/tenant';
import { redirect } from 'next/navigation';
import { addMember, assignSubscription, setMemberStatus, freezeSubscription, unfreezeSubscription } from '../actions';
import { SubmitBtn } from '../../../lib/submit';
export const dynamic = 'force-dynamic';
export default async function Members({ searchParams }: any) {
  const u = await currentUser(); if (!u?.tenant_id) redirect('/login');
  if (!can(u, 'members.view')) redirect('/portal');
  const T = u.tenant_id;
  const s = (searchParams?.q || '').toLowerCase();
  const limitHit = searchParams?.notice === 'limit';
  const f = (searchParams?.status || '').toLowerCase();
  const members = (await q(`SELECT m.*, s.id AS sub_id, s.status AS sub_status, s.ends_on, s.plan_snapshot,
      (SELECT coalesce(sum(total-amount_paid),0) FROM invoices i WHERE i.member_id=m.id AND i.status IN ('open','partial')) AS dues
    FROM members m LEFT JOIN LATERAL (SELECT * FROM member_subscriptions x WHERE x.member_id=m.id ORDER BY x.created_at DESC LIMIT 1) s ON true
    WHERE m.tenant_id=$1 AND ($2='' OR lower(m.full_name) LIKE '%'||$2||'%' OR lower(m.member_number) LIKE '%'||$2||'%' OR m.phone LIKE '%'||$2||'%')
      AND ($3='' OR ($3='dues' AND (SELECT coalesce(sum(total-amount_paid),0) FROM invoices i WHERE i.member_id=m.id AND i.status IN ('open','partial')) > 0)
        OR ($3='frozen' AND s.status='frozen') OR ($3='active' AND coalesce(s.status, m.status)='active')
        OR ($3='expiring' AND s.status='active' AND s.ends_on BETWEEN current_date AND current_date+15))
    ORDER BY m.member_number`, [T, s, f])).rows;
  const plans = (await q('SELECT id,name FROM membership_plans WHERE tenant_id=$1 AND active ORDER BY duration_days', [T])).rows;
  return (
    <>
      {limitHit && <div className="card" style={{ background: '#FFF4E5', marginBottom: 16, padding: '14px 18px' }}><b>Member limit reached.</b> <span className="sm">Your {String(searchParams?.plan || 'current')} plan allows {String(searchParams?.n || '')} members. Ask your platform admin to move your gym to a bigger plan, then add this member again.</span></div>}
      <div className="pagehead"><h1>Members</h1>
        <a className="btn" href="/portal/members/new">+ Add member & collect payment</a><span className="mut sm">{members.length} shown</span></div>
      <div className="grid c3" style={{ gridTemplateColumns: '1fr 340px' }}>
        <div className="card">
          <form className="row" style={{ marginBottom: 14 }}><input name="q" placeholder="Search name, number or phone" defaultValue={s} style={{ maxWidth: 320 }} /><button className="btn sec sm">Search</button></form>
          <div className="qa" style={{ marginBottom: 14 }}>
            {[['', 'All'], ['active', 'Active'], ['frozen', 'Frozen'], ['dues', 'With dues'], ['expiring', 'Expiring soon']].map(([v, l]) =>
              <a key={v} href={'/portal/members' + (v ? '?status=' + v : '')} style={f === v ? { borderColor: 'var(--brand)', color: 'var(--brand)', fontWeight: 700 } : {}}>{l}</a>)}
          </div>
          <table className="tbl cards"><thead><tr><th>Member</th><th>Subscription</th><th>Expires</th><th>Dues</th><th>Status</th><th></th></tr></thead><tbody>
            {members.map((m: any) => (
              <tr key={m.id}>
                <td className="idcell"><div className="row" style={{ gap: 10 }}>
                  <span className="avatar">{m.full_name.split(' ').map((w: string) => w[0]).slice(0, 2).join('')}</span>
                  <div><a href={'/portal/members/' + m.id}><b>{m.full_name}</b></a><br /><span className="mut sm">{m.member_number} · {m.phone}</span></div>
                </div></td>
                <td data-l="Subscription" className="sm">{m.plan_snapshot?.name || <span className="mut">none</span>}</td>
                <td data-l="Expires" className="sm mut">{m.ends_on ? fmtDate(m.ends_on) : '-'}</td>
                <td data-l="Dues" className="sm">{Number(m.dues) > 0 ? <span style={{ color: 'var(--warn)' }}>{fmtINR(m.dues)}</span> : '-'}</td>
                <td data-l="Status"><Pill s={m.sub_status || m.status} /></td>
                <td data-l="" className="sm">
                  {m.sub_status === 'active' && <form action={freezeSubscription} className="row"><input type="hidden" name="subscription_id" value={m.sub_id} /><input type="hidden" name="reason" value="member request" /><button className="btn sec sm">Freeze</button></form>}
                  {m.sub_status === 'frozen' && <form action={unfreezeSubscription}><input type="hidden" name="subscription_id" value={m.sub_id} /><button className="btn sec sm">Unfreeze</button></form>}
                </td>
              </tr>))}
          </tbody></table>
        </div>
        <div>
          <div className="card" id="new-member" style={{ marginBottom: 16 }}>
            <h3>Add member</h3>
            <form action={addMember}><input type="hidden" name="idem" value={crypto.randomUUID()} />
              <label>Full name</label><input name="full_name" required />
              <label>Phone</label><input name="phone" />
              <label>Email</label><input name="email" type="email" />
              <SubmitBtn className="btn" style={{ marginTop: 14 }} busy="Saving…">Add member</SubmitBtn>
            </form>
          </div>
          <div className="card" id="sell">
            <h3>Assign membership</h3>
            <p className="sm mut">Creates the subscription and a GST invoice in one step.</p>
            <form action={assignSubscription}><input type="hidden" name="idem" value={crypto.randomUUID()} />
              <label>Member</label>
              <select name="member_id">{members.map((m: any) => <option key={m.id} value={m.id}>{m.full_name} ({m.member_number})</option>)}</select>
              <label>Plan</label>
              <select name="plan_id">{plans.map((p: any) => <option key={p.id} value={p.id}>{p.name}</option>)}</select>
              <label>Start date</label><input type="date" name="starts_on" />
              <SubmitBtn className="btn" style={{ marginTop: 14 }} busy="Saving…">Assign and invoice</SubmitBtn>
            </form>
          </div>
        </div>
      </div>
    </>
  );
}
