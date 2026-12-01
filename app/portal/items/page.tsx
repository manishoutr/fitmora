import { q } from '../../../lib/db';
import { currentUser, can } from '../../../lib/auth';
import { fmtINR } from '../../../lib/tenant';
import { saveItem, toggleItem, adjustStock } from '../actions';
import { redirect } from 'next/navigation';
import Link from 'next/link';
export const dynamic = 'force-dynamic';

export default async function Items({ searchParams }: any) {
  const u = await currentUser(); if (!u?.tenant_id) redirect('/login');
  if (!can(u, 'invoices')) redirect('/portal');
  const sp = (await searchParams) || {};
  const items = (await q('SELECT * FROM items WHERE tenant_id=$1 ORDER BY active DESC, name', [u.tenant_id])).rows;
  const show = sp.show === 'inactive' ? 'inactive' : 'active';
  const rows = items.filter((i: any) => show === 'active' ? i.active : !i.active);
  const editing = sp.edit ? items.find((i: any) => i.id === sp.edit) : null;
  const formOpen = sp.new === '1' || !!editing;
  const low = items.filter((i: any) => i.active && i.track_stock && Number(i.stock_qty) <= Number(i.low_stock_at));
  return (
    <>
      <div className="pagehead">
        <h1>Items</h1>
        <Link href="/portal/items?new=1" className="btn">+ New item</Link>
      </div>
      {low.length > 0 && (
        <div className="flash err" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <b>Low stock:</b> {low.map((i: any) => `${i.name} (${i.stock_qty} left)`).join(', ')}
        </div>
      )}
      <div style={{ display: 'grid', gridTemplateColumns: formOpen ? 'minmax(0,1fr) 340px' : '1fr', gap: 20, alignItems: 'start' }}>
        <div className="card" style={{ padding: 0 }}>
          <div style={{ display: 'flex', gap: 4, padding: '12px 16px 0', borderBottom: '1px solid var(--line)' }}>
            {[['active', 'Active', items.filter((i: any) => i.active).length], ['inactive', 'Inactive', items.filter((i: any) => !i.active).length]].map(([k, l, n]: any) => (
              <Link key={k} href={'/portal/items?show=' + k} style={{ padding: '8px 12px 10px', fontSize: 14, fontWeight: show === k ? 700 : 500, color: show === k ? 'var(--brand)' : 'var(--mut)', borderBottom: show === k ? '2px solid var(--brand)' : '2px solid transparent', marginBottom: -1 }}>{l} <span style={{ fontSize: 12 }}>{n}</span></Link>))}
          </div>
          <table className="tbl"><thead><tr><th>Name</th><th>Description</th><th>Unit</th><th style={{ textAlign: 'right' }}>Rate</th><th style={{ textAlign: 'right' }}>GST</th><th style={{ textAlign: 'right' }}>Stock</th><th></th></tr></thead><tbody>
            {rows.map((i: any) => (
              <tr key={i.id}>
                <td className="sm"><b>{i.name}</b></td>
                <td className="sm mut">{i.description || '-'}</td>
                <td className="sm mut">{i.unit}</td>
                <td className="sm" style={{ textAlign: 'right' }}>{fmtINR(i.rate)}</td>
                <td className="sm" style={{ textAlign: 'right' }}>{Number(i.tax_pct)}%</td>
                <td className="sm" style={{ textAlign: 'right' }}>
                  {i.track_stock ? (
                    <span>
                      {Number(i.stock_qty) <= Number(i.low_stock_at) ? <span style={{ color: 'var(--bad)', fontWeight: 700 }}>{i.stock_qty} low</span> : i.stock_qty}
                      <form action={adjustStock} style={{ display: 'inline-flex', gap: 4, marginLeft: 8 }}>
                        <input type="hidden" name="item_id" value={i.id} />
                        <input name="delta" type="number" step="1" placeholder="+qty" style={{ width: 64, padding: '4px 8px', fontSize: 12 }} />
                        <button className="btn sec sm" type="submit">Add</button>
                      </form>
                    </span>
                  ) : <span className="mut">-</span>}
                </td>
                <td style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
                  <Link href={'/portal/items?edit=' + i.id} className="btn sec sm">Edit</Link>{' '}
                  <form action={toggleItem} style={{ display: 'inline' }}><input type="hidden" name="id" value={i.id} /><button className="btn sec sm">{i.active ? 'Deactivate' : 'Activate'}</button></form>
                </td>
              </tr>))}
            {rows.length === 0 && <tr><td colSpan={6} className="sm mut" style={{ padding: 30, textAlign: 'center' }}>{show === 'active' ? 'No items yet. Add services and products you bill for, then pick them on invoices.' : 'No inactive items.'}</td></tr>}
          </tbody></table>
        </div>
        {formOpen && (
          <div className="card">
            <h3>{editing ? 'Edit item' : 'New item'}</h3>
            <form action={saveItem}>
              {editing && <input type="hidden" name="id" value={editing.id} />}
              <label>Name *</label><input name="name" required defaultValue={editing?.name || ''} placeholder="e.g. Personal training session" />
              <label>Description</label><input name="description" defaultValue={editing?.description || ''} />
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                <div><label>Rate (Rs) *</label><input name="rate" type="number" min="0" step="0.01" required defaultValue={editing ? Number(editing.rate) : ''} /></div>
                <div><label>GST %</label><select name="tax_pct" defaultValue={editing ? Number(editing.tax_pct) : 18}>{[0, 5, 12, 18, 28].map(r => <option key={r} value={r}>{r}%</option>)}</select></div>
              </div>
              <label>Unit</label>
              <select name="unit" defaultValue={editing?.unit || 'nos'}>{['nos', 'session', 'month', 'day', 'hour', 'kg'].map(x => <option key={x}>{x}</option>)}</select>
              <label style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 14, color: 'var(--txt)' }}><input type="checkbox" name="track_stock" defaultChecked={editing?.track_stock || false} style={{ width: 'auto' }} /> Track stock for this item</label>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                <div><label>Stock on hand</label><input name="stock_qty" type="number" min="0" step="1" defaultValue={editing ? Number(editing.stock_qty) : 0} /></div>
                <div><label>Low-stock alert at</label><input name="low_stock_at" type="number" min="0" step="1" defaultValue={editing ? Number(editing.low_stock_at) : 5} /></div>
              </div>
              <div style={{ display: 'flex', gap: 8, marginTop: 14 }}><button className="btn">Save</button><Link href="/portal/items" className="btn sec">Cancel</Link></div>
            </form>
          </div>)}
      </div>
    </>
  );
}
