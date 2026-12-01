import { q } from '../../../lib/db';
export const dynamic = 'force-dynamic';
export default async function Audit({ searchParams }: { searchParams: { q?: string } }) {
  const term = (searchParams.q || '').trim();
  const rows = term
    ? (await q(`SELECT a.*, t.slug FROM audit_log a LEFT JOIN tenants t ON t.id=a.tenant_id
        WHERE a.action ILIKE $1 OR a.actor_name ILIKE $1 OR a.entity ILIKE $1 OR t.slug ILIKE $1
        ORDER BY a.at DESC LIMIT 200`, [`%${term}%`])).rows
    : (await q(`SELECT a.*, t.slug FROM audit_log a LEFT JOIN tenants t ON t.id=a.tenant_id ORDER BY a.at DESC LIMIT 100`)).rows;
  return (
    <>
      <div className="pagehead"><h1>Global audit log</h1></div>
      <form className="row" style={{ marginBottom: 14 }} action="/admin/audit">
        <input name="q" defaultValue={term} placeholder="Search action, actor, tenant or entity" style={{ maxWidth: 360 }} />
        <button className="btn sec" type="submit">Search</button>
      </form>
      <div className="card"><table className="tbl"><thead><tr><th>When</th><th>Tenant</th><th>Actor</th><th>Action</th><th>Entity</th></tr></thead><tbody>
        {rows.map((r: any) => <tr key={r.id}><td className="sm mut">{new Date(r.at).toLocaleString('en-IN')}</td><td className="sm">{r.slug || 'platform'}</td><td className="sm">{r.actor_name}</td><td className="sm">{r.action}</td><td className="sm mut">{r.entity}</td></tr>)}
        {rows.length === 0 && <tr><td className="sm mut" colSpan={5}>No audit rows match.</td></tr>}
      </tbody></table></div>
    </>
  );
}
