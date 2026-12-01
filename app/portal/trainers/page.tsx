import { q } from '../../../lib/db';
import { currentUser, can } from '../../../lib/auth';
import { fmtINR } from '../../../lib/tenant';
import { redirect } from 'next/navigation';
import { addPtPackage, usePtSession } from '../actions';
export const dynamic = 'force-dynamic';

export default async function Trainers() {
  const u = await currentUser(); if (!u?.tenant_id) redirect('/login');
  if (!can(u, 'trainers')) redirect('/portal');
  const T = u.tenant_id;
  const [trainers, pkgs, activeMpp] = await Promise.all([
    q(`SELECT u.id, u.full_name, u.email, u.status,
        (SELECT count(*)::int FROM trainer_assignments a WHERE a.trainer_id=u.id AND a.active) AS members,
        (SELECT count(*)::int FROM pt_session_logs l WHERE l.logged_by=u.id AND l.at >= date_trunc('month', now())) AS sessions_month,
        (SELECT coalesce(sum(p.price * p.commission_pct / 100),0) FROM member_pt_packages m JOIN pt_packages p ON p.id=m.package_id
          WHERE m.trainer_id=u.id AND m.purchased_at >= date_trunc('month', now())) AS commission_month
       FROM users u WHERE u.tenant_id=$1 AND u.role='trainer' ORDER BY u.full_name`, [T]),
    q(`SELECT * FROM pt_packages WHERE tenant_id=$1 AND active ORDER BY price`, [T]),
    q(`SELECT m.id, m.sessions_total, m.sessions_used, p.name AS package, mb.full_name AS member, u2.full_name AS trainer
       FROM member_pt_packages m JOIN pt_packages p ON p.id=m.package_id JOIN members mb ON mb.id=m.member_id
       LEFT JOIN users u2 ON u2.id=m.trainer_id
       WHERE m.tenant_id=$1 AND m.status='active' ORDER BY m.purchased_at DESC LIMIT 12`, [T]),
  ]);
  return (
    <>
      <div className="pagehead"><h1>Trainers & personal training</h1><span className="mut sm">Assignments, PT packages and commissions.</span></div>
      <div className="grid c2">
        <div className="card"><h3 style={{ marginBottom: 12 }}>Trainers</h3>
          {trainers.rows.length === 0 && <p className="sm mut">No trainer accounts yet. Add one from Settings - Staff accounts.</p>}
          <table className="tbl cards"><thead><tr><th>Trainer</th><th>Members</th><th>Sessions this month</th><th>Commission this month</th></tr></thead><tbody>
            {trainers.rows.map((t: any) => <tr key={t.id}>
              <td data-l="Trainer" className="sm"><b>{t.full_name}</b><div className="mut sm">{t.email}{t.status !== 'active' ? ' · suspended' : ''}</div></td>
              <td data-l="Members" className="sm">{t.members}</td><td data-l="Sessions this month" className="sm">{t.sessions_month}</td><td data-l="Commission this month" className="sm">{fmtINR(t.commission_month)}</td>
            </tr>)}
          </tbody></table>
          <p className="sm mut" style={{ marginTop: 8 }}>Commission is each package's commission % applied to PT sales this month.</p>
        </div>
        <div className="card"><h3 style={{ marginBottom: 12 }}>PT packages</h3>
          <table className="tbl cards"><thead><tr><th>Package</th><th>Sessions</th><th>Price</th><th>Commission</th></tr></thead><tbody>
            {pkgs.rows.map((p: any) => <tr key={p.id}><td data-l="Package" className="sm"><b>{p.name}</b></td><td data-l="Sessions" className="sm">{p.sessions}</td><td data-l="Price" className="sm">{fmtINR(p.price)}</td><td data-l="Commission" className="sm">{p.commission_pct}%</td></tr>)}
            {pkgs.rows.length === 0 && <tr><td className="sm mut" colSpan={4}>No packages yet.</td></tr>}
          </tbody></table>
          <form action={addPtPackage} style={{ marginTop: 14 }}>
            <div className="grid c4" style={{ gap: 12, alignItems: 'end' }}>
              <div><label>Package name</label><input name="name" className="input" required /></div>
              <div><label>Sessions</label><input name="sessions" className="input" type="number" min="1" required /></div>
              <div><label>Price (Rs)</label><input name="price" className="input" type="number" min="0" step="0.01" required /></div>
              <div><label>Commission %</label><input name="commission_pct" className="input" type="number" min="0" max="100" step="0.5" /></div>
            </div>
            <button className="btn" type="submit" style={{ marginTop: 12 }}>Add package</button>
          </form>
          <p className="sm mut" style={{ marginTop: 8 }}>Sell a package from a member's profile; the invoice is created automatically.</p>
        </div>
        <div className="card" style={{ gridColumn: '1 / -1' }}><h3 style={{ marginBottom: 12 }}>Active PT packages</h3>
          {activeMpp.rows.length === 0 && <p className="sm mut">No active PT packages.</p>}
          <table className="tbl cards"><thead><tr><th>Member</th><th>Package</th><th>Trainer</th><th>Sessions left</th><th></th></tr></thead><tbody>
            {activeMpp.rows.map((m: any) => <tr key={m.id}>
              <td data-l="Member" className="sm"><b>{m.member}</b></td><td data-l="Package" className="sm">{m.package}</td><td data-l="Trainer" className="sm">{m.trainer || '-'}</td>
              <td data-l="Sessions left" className="sm">{m.sessions_total - m.sessions_used} of {m.sessions_total}</td>
              <td><form action={usePtSession}><input type="hidden" name="mpp_id" value={m.id} /><button className="btn sm sec" type="submit">Log session</button></form></td>
            </tr>)}
          </tbody></table>
        </div>
      </div>
    </>
  );
}
