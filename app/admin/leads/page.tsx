import { q } from '../../../lib/db';
import { Pill } from '../../../lib/ui';
import { fmtDate } from '../../../lib/tenant';
import { updateLeadStatus } from '../actions';
export const dynamic = 'force-dynamic';
export default async function Leads() {
  const leads = (await q('SELECT * FROM leads ORDER BY created_at DESC')).rows;
  const STATUSES = ['New','Contacted','Demo Scheduled','Proposal Sent','Negotiation','Won','Lost'];
  return (
    <>
      <div className="pagehead"><h1>Leads</h1><span className="mut sm">{leads.length} total</span></div>
      <div className="card">
        <table className="tbl"><thead><tr><th>Gym</th><th>Contact</th><th>City / size</th><th>Requirement</th><th>Received</th><th>Status</th></tr></thead><tbody>
          {leads.map((l: any) => (
            <tr key={l.id}>
              <td><b>{l.gym_name}</b><br /><span className="mut sm">{l.name}</span></td>
              <td className="sm">{l.phone}<br /><span className="mut">{l.email}</span></td>
              <td className="sm">{l.city || '-'}<br /><span className="mut">{l.size}</span></td>
              <td className="sm mut">{l.requirement}</td>
              <td className="sm mut">{fmtDate(l.created_at)}</td>
              <td><form action={updateLeadStatus} className="row">
                <input type="hidden" name="lead_id" value={l.id} />
                <select name="status" defaultValue={l.status} style={{ width: 150, padding: '5px 8px' }}>{STATUSES.map(s => <option key={s}>{s}</option>)}</select>
                <button className="btn sec sm">Save</button></form></td>
            </tr>))}
        </tbody></table>
      </div>
    </>
  );
}
