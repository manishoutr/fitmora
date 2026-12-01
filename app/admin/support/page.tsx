import { q } from '../../../lib/db';
import { fmtDate } from '../../../lib/tenant';
import { Pill } from '../../../lib/ui';
import { answerTicket } from '../actions';
export const dynamic = 'force-dynamic';

export default async function AdminSupport() {
  const tickets = (await q(`SELECT st.*, b.display_name FROM support_tickets st JOIN tenants t ON t.id=st.tenant_id LEFT JOIN tenant_branding b ON b.tenant_id=t.id ORDER BY st.created_at DESC LIMIT 100`)).rows;
  return (
    <>
      <div className="pagehead"><h1>Support tickets</h1><span className="mut sm">{tickets.filter((t: any) => t.status === 'open').length} open.</span></div>
      <div className="grid c2">
        {tickets.map((t: any) => (
          <div className="card" key={t.id}>
            <div className="row" style={{ justifyContent: 'space-between' }}>
              <h3 style={{ fontSize: 16 }}>{t.subject}</h3><Pill s={t.status} />
            </div>
            <p className="sm mut">{t.display_name} · {fmtDate(t.created_at)}</p>
            <p className="sm" style={{ marginTop: 8 }}>{t.body}</p>
            {t.reply && <p className="sm" style={{ marginTop: 8, padding: 10, background: 'var(--line)', borderRadius: 10 }}><b>Reply:</b> {t.reply}</p>}
            {t.status === 'open' && (
              <form action={answerTicket} style={{ marginTop: 10 }}>
                <input type="hidden" name="ticket_id" value={t.id} />
                <textarea name="reply" rows={2} required placeholder="Reply to the gym" />
                <div className="row" style={{ gap: 8, marginTop: 8 }}>
                  <button className="btn sm" name="status" value="answered" type="submit">Send reply</button>
                  <button className="btn sm sec" name="status" value="closed" type="submit">Reply and close</button>
                </div>
              </form>
            )}
          </div>
        ))}
        {tickets.length === 0 && <div className="card"><p className="sm mut">No tickets yet. Gyms raise them from their Settings page.</p></div>}
      </div>
    </>
  );
}
