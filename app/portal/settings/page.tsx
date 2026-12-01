import { q } from '../../../lib/db';
import { currentUser, can } from '../../../lib/auth';
import { redirect } from 'next/navigation';
import { tenantById } from '../../../lib/tenant';
import { addAnnouncement, addStaff, setStaffStatus, openTicket } from '../actions';
import { Pill } from '../../../lib/ui';
export const dynamic = 'force-dynamic';
export default async function Settings() {
  const u = await currentUser(); if (!u?.tenant_id) redirect('/login');
  if (!can(u, 'settings.view')) redirect('/portal');
  const t = await tenantById(u.tenant_id);
  const staff = (await q(`SELECT id,full_name,email,role,status FROM users WHERE tenant_id=$1 AND role NOT IN ('member') ORDER BY role`, [u.tenant_id])).rows;
  const tickets = (await q(`SELECT id,subject,reply,status FROM support_tickets WHERE tenant_id=$1 ORDER BY created_at DESC LIMIT 10`, [u.tenant_id])).rows;
  return (
    <>
      <div className="pagehead"><h1>Gym settings</h1></div>
      <div className="grid c2">
        <div className="card"><h3>Branding</h3>
          <p className="sm mut">Your members see these colours and this name in the app. Branding is managed centrally by FITMORA in this build; request changes through support.</p>
          <div style={{ height: 54, borderRadius: 12, margin: '12px 0', background: `linear-gradient(135deg, ${t.primary_color}, ${t.accent_color})`, display: 'flex', alignItems: 'center', padding: '0 16px', fontWeight: 800 }}>{t.display_name}</div>
          <p className="sm"><b>{t.name}</b><br /><span className="mut">{t.address} - {t.phone}</span></p>
        </div>
        <div className="card"><h3>Staff accounts</h3>
          <table className="tbl cards" style={{ marginTop: 10 }}><thead><tr><th>Name</th><th>Email</th><th>Role</th><th></th></tr></thead><tbody>
            {staff.map((s: any) => <tr key={s.email}>
              <td data-l="Name" className="sm">{s.full_name}{s.status !== 'active' && <span className="mut"> (suspended)</span>}</td>
              <td data-l="Email" className="sm mut">{s.email}</td>
              <td data-l="Role" className="sm" style={{ textTransform: 'capitalize' }}>{s.role.replace(/_/g, ' ')}</td>
              <td>{s.email !== u.email && <form action={setStaffStatus}><input type="hidden" name="user_id" value={s.id} /><input type="hidden" name="status" value={s.status === 'active' ? 'suspended' : 'active'} /><button className="btn sm sec" type="submit">{s.status === 'active' ? 'Suspend' : 'Reactivate'}</button></form>}</td>
            </tr>)}
          </tbody></table>
          <form action={addStaff} style={{ marginTop: 14 }}>
            <div className="grid c2" style={{ gap: 12 }}>
              <div><label>Full name</label><input name="full_name" className="input" required /></div>
              <div><label>Email</label><input name="email" className="input" type="email" required /></div>
              <div><label>Role</label><select name="role" className="input" defaultValue="trainer">
                <option value="trainer">Trainer</option>
                <option value="receptionist">Receptionist</option>
                <option value="accountant">Accountant</option>
                <option value="gym_manager">Gym manager</option>
              </select></div>
              <div><label>Password</label><input name="password" className="input" placeholder="Leave blank for demo1234" /></div>
            </div>
            <button className="btn" type="submit" style={{ marginTop: 12 }}>Add staff</button>
          </form>
          <p className="sm mut" style={{ marginTop: 8 }}>Roles decide what each person can open. A suspended account cannot sign in.</p>
        </div>
        <div className="card"><h3>New announcement</h3>
          <p className="sm mut">Goes to every active member's app notification centre.</p>
          <form action={addAnnouncement}>
            <label>Title</label><input name="title" required />
            <label>Message</label><textarea name="body" rows={3} required />
            <button className="btn" style={{ marginTop: 14 }}>Publish</button>
          </form>
        </div>
        <div className="card"><h3>Support</h3>
          <p className="sm mut">Raise a ticket with FITMORA support.</p>
          <form action={openTicket}>
            <label>Subject</label><input name="subject" required />
            <label>Message</label><textarea name="body" rows={3} required />
            <button className="btn" style={{ marginTop: 14 }}>Send ticket</button>
          </form>
          <table className="tbl" style={{ marginTop: 14 }}><tbody>
            {tickets.map((tk: any) => <tr key={tk.id}><td className="sm">{tk.subject}<div className="mut sm">{tk.reply ? `Reply: ${tk.reply}` : 'Awaiting reply'}</div></td><td><Pill s={tk.status} /></td></tr>)}
          </tbody></table>
        </div>
        <div className="card"><h3>Billing configuration</h3>
          <p className="sm mut">Invoice prefix: derived from gym slug + financial year. GST rates are set per membership plan. Online payments via Razorpay plug in here once gateway credentials are provided by the owner (no payment credentials stored in this build).</p>
        </div>
      </div>
    </>
  );
}
