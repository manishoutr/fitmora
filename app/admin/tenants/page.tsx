import { q } from '../../../lib/db';
import { Pill } from '../../../lib/ui';
import { updateBranding } from '../actions';
export const dynamic = 'force-dynamic';
export default async function Tenants() {
  const ts = (await q(`SELECT t.*, b.display_name, b.primary_color, b.accent_color, b.splash_text FROM tenants t LEFT JOIN tenant_branding b ON b.tenant_id=t.id ORDER BY t.created_at`)).rows;
  return (
    <>
      <div className="pagehead"><h1>White-label configuration</h1></div>
      <div className="grid c2">
        {ts.map((t: any) => (
          <div className="card" key={t.id}>
            <div className="row" style={{ justifyContent: 'space-between' }}>
              <h3>{t.display_name}</h3><Pill s={t.status} />
            </div>
            <div style={{ height: 54, borderRadius: 12, margin: '12px 0', background: `linear-gradient(135deg, ${t.primary_color}, ${t.accent_color})`, display: 'flex', alignItems: 'center', padding: '0 16px', fontWeight: 800 }}>{t.display_name}</div>
            <form action={updateBranding}>
              <input type="hidden" name="tenant_id" value={t.id} />
              <label>Display name</label><input name="display_name" defaultValue={t.display_name} />
              <div className="grid c2">
                <div><label>Brand colour</label><input type="color" name="primary_color" defaultValue={t.primary_color} style={{ height: 40, padding: 4 }} /></div>
                <div><label>Accent</label><input type="color" name="accent_color" defaultValue={t.accent_color} style={{ height: 40, padding: 4 }} /></div>
              </div>
              <label>Splash text</label><input name="splash_text" defaultValue={t.splash_text || ''} />
              <button className="btn sm" style={{ marginTop: 14 }}>Save branding</button>
            </form>
          </div>))}
      </div>
    </>
  );
}
