import { q } from '../../../../lib/db';
import { currentUser, can } from '../../../../lib/auth';
import { Pill } from '../../../../lib/ui';
import { fmtDate, fmtINR } from '../../../../lib/tenant';
import { redirect } from 'next/navigation';
import Link from 'next/link';
import { cancelSubscription, assignTrainer, sellPtPackage, usePtSession } from '../../actions';
export const dynamic = 'force-dynamic';

export default async function MemberProfile({ params }: any) {
  const u = await currentUser(); if (!u?.tenant_id) redirect('/login');
  if (!can(u, 'members.view')) redirect('/portal');
  const T = u.tenant_id;
  const { id } = await params;
  const m = (await q(`SELECT m.*, (SELECT coalesce(sum(total-amount_paid),0) FROM invoices i WHERE i.member_id=m.id AND i.status IN ('open','partial')) AS dues
    FROM members m WHERE m.id=$1 AND m.tenant_id=$2`, [id, T])).rows[0];
  if (!m) redirect('/portal/members');
  const [trainers, assignment, ptPkgs, sellablePkgs, subs, payments, attendance] = await Promise.all([
    q(`SELECT id, full_name FROM users WHERE tenant_id=$1 AND role='trainer' AND status='active' ORDER BY full_name`, [T]),
    q(`SELECT a.note, u.full_name AS trainer FROM trainer_assignments a JOIN users u ON u.id=a.trainer_id WHERE a.member_id=$1 AND a.tenant_id=$2 AND a.active LIMIT 1`, [id, T]),
    q(`SELECT m.id, m.sessions_total, m.sessions_used, m.status, m.purchased_at, p.name AS package, u2.full_name AS trainer
       FROM member_pt_packages m JOIN pt_packages p ON p.id=m.package_id LEFT JOIN users u2 ON u2.id=m.trainer_id
       WHERE m.member_id=$1 AND m.tenant_id=$2 ORDER BY m.purchased_at DESC`, [id, T]),
    q(`SELECT id, name, sessions, price FROM pt_packages WHERE tenant_id=$1 AND active ORDER BY price`, [T]),
    q(`SELECT s.*, (SELECT status FROM invoices i WHERE i.subscription_id=s.id ORDER BY i.created_at DESC LIMIT 1) AS inv_status
       FROM member_subscriptions s WHERE s.member_id=$1 ORDER BY s.created_at DESC`, [id]),
    q(`SELECT p.*, (SELECT string_agg(i.invoice_number, ', ') FROM payment_allocations a JOIN invoices i ON i.id=a.invoice_id WHERE a.payment_id=p.id) AS invoice_number FROM payments p WHERE p.member_id=$1 ORDER BY p.created_at DESC LIMIT 10`, [id]),
    q(`SELECT at, result, source FROM attendance_events WHERE member_id=$1 AND kind='check_in' ORDER BY at DESC LIMIT 10`, [id]),
  ]);
  const initials = m.full_name.split(' ').map((w: string) => w[0]).slice(0, 2).join('');
  return (
    <>
      <div className="pagehead">
        <div className="row" style={{ gap: 14 }}>
          <span className="avatar" style={{ width: 52, height: 52, fontSize: 20 }}>{initials}</span>
          <div>
            <h1>{m.full_name}</h1>
            <span className="mut sm">{m.member_number} · {m.phone || 'no phone'} · joined {fmtDate(m.joined_on)}</span>
          </div>
        </div>
        <div className="row">
          <Pill s={m.status} />
          {Number(m.dues) > 0 && <span className="pill warn">dues {fmtINR(m.dues)}</span>}
        </div>
      </div>
      <div className="grid c3">
        <div className="card">
          <h3 style={{ marginBottom: 12 }}>Membership history</h3>
          {subs.rows.length === 0 && <p className="sm mut">No memberships yet. Assign one from the Members page.</p>}
          {subs.rows.map((s: any) => (
            <div key={s.id} style={{ padding: '10px 0', borderBottom: '1px solid var(--line)' }}>
              <div className="row" style={{ justifyContent: 'space-between' }}>
                <b className="sm">{s.plan_snapshot?.name || 'Plan'}</b>
                <Pill s={s.status} />
              </div>
              <div className="sm mut" style={{ marginTop: 3 }}>{fmtDate(s.starts_on)} to {fmtDate(s.ends_on)} · {fmtINR(s.plan_snapshot?.price || 0)}</div>
              {['active', 'frozen', 'pending_payment', 'draft'].includes(s.status) && (
                <form action={cancelSubscription} className="row" style={{ marginTop: 8, gap: 6 }}>
                  <input type="hidden" name="subscription_id" value={s.id} />
                  <input type="hidden" name="member_id" value={m.id} />
                  <input name="reason" className="input" placeholder="Cancellation reason (optional)" style={{ flex: 1, padding: '6px 10px', fontSize: 13 }} />
                  <button className="btn sm danger" type="submit">Cancel membership</button>
                </form>
              )}
            </div>
          ))}
        </div>
        <div className="card">
          <h3 style={{ marginBottom: 12 }}>Payment history</h3>
          {payments.rows.length === 0 && <p className="sm mut">No payments recorded yet.</p>}
          {payments.rows.map((p: any) => (
            <div key={p.id} className="row" style={{ justifyContent: 'space-between', padding: '9px 0', borderBottom: '1px solid var(--line)' }}>
              <div><b className="sm">{fmtINR(p.amount)}</b><div className="sm mut">{p.method} · {p.invoice_number || 'manual'}</div></div>
              <span className="sm mut">{fmtDate(p.created_at)}</span>
            </div>
          ))}
        </div>
        <div className="card">
          <h3 style={{ marginBottom: 12 }}>Recent attendance</h3>
          {attendance.rows.length === 0 && <p className="sm mut">No check-ins yet.</p>}
          {attendance.rows.map((a: any, i: number) => (
            <div key={i} className="row" style={{ justifyContent: 'space-between', padding: '9px 0', borderBottom: '1px solid var(--line)' }}>
              <span className="sm">{new Date(a.at).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}</span>
              <span className="row" style={{ gap: 6 }}><span className="badge">{a.source}</span><Pill s={a.result} /></span>
            </div>
          ))}
        </div>
        <div className="card">
          <h3 style={{ marginBottom: 12 }}>Trainer</h3>
          {assignment.rows[0] ? <p className="sm"><b>{assignment.rows[0].trainer}</b>{assignment.rows[0].note ? <span className="mut"> - {assignment.rows[0].note}</span> : ''}</p> : <p className="sm mut">No trainer assigned.</p>}
          {trainers.rows.length > 0 && (
            <form action={assignTrainer} className="row" style={{ marginTop: 10, gap: 6 }}>
              <input type="hidden" name="member_id" value={m.id} />
              <select name="trainer_id" className="input" style={{ flex: 1 }}>
                {trainers.rows.map((t: any) => <option key={t.id} value={t.id}>{t.full_name}</option>)}
              </select>
              <button className="btn sm" type="submit">Assign</button>
            </form>
          )}
        </div>
        <div className="card">
          <h3 style={{ marginBottom: 12 }}>Personal training</h3>
          {ptPkgs.rows.length === 0 && <p className="sm mut">No PT packages yet.</p>}
          {ptPkgs.rows.map((p: any) => (
            <div key={p.id} className="row" style={{ justifyContent: 'space-between', padding: '9px 0', borderBottom: '1px solid var(--line)' }}>
              <div><b className="sm">{p.package}</b><div className="sm mut">{p.trainer || 'no trainer'} · {p.sessions_total - p.sessions_used} of {p.sessions_total} left · {p.status}</div></div>
              {p.status === 'active' && <form action={usePtSession}><input type="hidden" name="mpp_id" value={p.id} /><button className="btn sm sec" type="submit">Log session</button></form>}
            </div>
          ))}
          {sellablePkgs.rows.length > 0 && (
            <form action={sellPtPackage} className="row" style={{ marginTop: 10, gap: 6 }}>
              <input type="hidden" name="member_id" value={m.id} />
              <select name="package_id" className="input" style={{ flex: 1 }}>
                {sellablePkgs.rows.map((p: any) => <option key={p.id} value={p.id}>{p.name} - {p.sessions} sessions, Rs {p.price}</option>)}
              </select>
              <select name="trainer_id" className="input" style={{ flex: 1 }}>
                <option value="">No trainer</option>
                {trainers.rows.map((t: any) => <option key={t.id} value={t.id}>{t.full_name}</option>)}
              </select>
              <button className="btn sm" type="submit">Sell</button>
            </form>
          )}
          <p className="sm mut" style={{ marginTop: 8 }}>Selling creates an invoice; record the payment from the invoice page.</p>
        </div>
      </div>
      <p className="sm mut" style={{ marginTop: 16 }}><Link href="/portal/members" style={{ color: 'var(--brand)' }}>Back to members</Link></p>
    </>
  );
}
