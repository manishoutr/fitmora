'use client';
import { useState } from 'react';
import { createInvoice } from '../../actions';

type Line = { description: string; qty: number; unit_price: number; tax_pct: number };
const inr = (n: number) => 'Rs ' + n.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const today = () => new Date().toISOString().slice(0, 10);
const plus = (d: string, n: number) => { const x = new Date(d); x.setDate(x.getDate() + n); return x.toISOString().slice(0, 10); };

export default function InvoiceForm({ members, plans, items, tenant }: any) {
  const [pick, setPick] = useState<number | null>(null);
  const [pq, setPq] = useState('');
  const [memberId, setMemberId] = useState('');
  const [issued, setIssued] = useState(today());
  const [terms, setTerms] = useState(10);
  const [lines, setLines] = useState<Line[]>([{ description: '', qty: 1, unit_price: 0, tax_pct: 18 }]);
  const [discount, setDiscount] = useState(0);
  const [notes, setNotes] = useState('Thanks for training with us.');
  const due = plus(issued, terms);
  const member = members.find((m: any) => m.id === memberId);
  const set = (i: number, patch: Partial<Line>) => setLines(ls => ls.map((l, j) => j === i ? { ...l, ...patch } : l));
  const sub = lines.reduce((a, l) => a + l.qty * l.unit_price, 0);
  const disc = Math.min(discount, sub);
  const rawTax = lines.reduce((a, l) => a + l.qty * l.unit_price * l.tax_pct / 100, 0);
  const tax = sub ? rawTax * (sub - disc) / sub : 0;
  const total = sub - disc + tax;
  const taxByRate: Record<string, number> = {};
  lines.forEach(l => { if (l.tax_pct) taxByRate[l.tax_pct] = (taxByRate[l.tax_pct] || 0) + (sub ? l.qty * l.unit_price * l.tax_pct / 100 * (sub - disc) / sub : 0); });
  const addPlan = (id: string) => {
    const p = plans.find((x: any) => x.id === id); if (!p) return;
    setLines(ls => [...ls.filter(l => l.description || l.unit_price), { description: p.name + ' membership', qty: 1, unit_price: Number(p.price), tax_pct: Number(p.tax_pct) }]);
  };
  const cell: any = { padding: '8px 6px', fontSize: 14, margin: 0 };
  return (
    <form action={createInvoice} style={{ display: 'grid', gridTemplateColumns: 'minmax(0,1.25fr) minmax(0,1fr)', gap: 20, alignItems: 'start' }}>
      <input type="hidden" name="lines" value={JSON.stringify(lines)} />
      <div className="card">
        <label>Customer name *</label>
        <select name="member_id" required value={memberId} onChange={e => setMemberId(e.target.value)}>
          <option value="">Select a member</option>
          {members.map((m: any) => <option key={m.id} value={m.id}>{m.full_name} ({m.member_number})</option>)}
        </select>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 12 }}>
          <div><label>Invoice date *</label><input type="date" name="issued_on" value={issued} onChange={e => setIssued(e.target.value)} required /></div>
          <div><label>Terms</label>
            <select value={terms} onChange={e => setTerms(Number(e.target.value))}>
              <option value={0}>Due on receipt</option><option value={7}>Net 7</option><option value={10}>Net 10</option><option value={15}>Net 15</option><option value={30}>Net 30</option>
            </select></div>
          <div><label>Due date</label><input type="date" name="due_on" value={due} readOnly /></div>
        </div>
        <h3 style={{ margin: '22px 0 8px' }}>Item table</h3>
        <table className="tbl" style={{ tableLayout: 'fixed' }}>
          <thead><tr><th style={{ width: '38%' }}>Item details</th><th style={{ width: 60 }}>Qty</th><th style={{ width: 90 }}>Rate</th><th style={{ width: 70 }}>GST %</th><th style={{ textAlign: 'right' }}>Amount</th><th style={{ width: 28 }}></th></tr></thead>
          <tbody>
            {lines.map((l, i) => (
              <tr key={i}>
                <td style={{ padding: '4px 2px', position: 'relative' }}>
                  <input style={cell} placeholder="Type or select a saved item" value={l.description}
                    onFocus={() => { setPick(i); setPq(''); }} onBlur={() => setTimeout(() => setPick(p => p === i ? null : p), 150)}
                    onChange={e => { set(i, { description: e.target.value }); setPq(e.target.value); setPick(i); }} />
                  {pick === i && (
                    <div style={{ position: 'absolute', zIndex: 20, left: 0, right: -40, top: '100%', background: '#fff', borderRadius: 12, boxShadow: '0 8px 30px rgba(0,0,0,.18)', maxHeight: 240, overflowY: 'auto', padding: 4 }}>
                      {items.filter((x: any) => x.name.toLowerCase().includes(pq.toLowerCase())).map((x: any) => (
                        <div key={x.id} onMouseDown={e => { e.preventDefault(); set(i, { description: x.name, unit_price: Number(x.rate), tax_pct: Number(x.tax_pct) }); setPick(null); }}
                          style={{ padding: '8px 10px', borderRadius: 8, cursor: 'pointer', display: 'flex', justifyContent: 'space-between', gap: 10 }}
                          onMouseEnter={e => (e.currentTarget.style.background = '#F2F2F7')} onMouseLeave={e => (e.currentTarget.style.background = '')}>
                          <span><b style={{ fontSize: 13.5 }}>{x.name}</b>{x.description && <div className="mut" style={{ fontSize: 12 }}>{x.description}</div>}</span>
                          <span style={{ fontSize: 13, whiteSpace: 'nowrap' }}>Rs {Number(x.rate).toLocaleString('en-IN')}<div className="mut" style={{ fontSize: 11, textAlign: 'right' }}>GST {Number(x.tax_pct)}%</div></span>
                        </div>))}
                      {items.filter((x: any) => x.name.toLowerCase().includes(pq.toLowerCase())).length === 0 && <div className="mut sm" style={{ padding: 10 }}>No saved item matches. Keep typing to use it as a one-off line.</div>}
                      <a href="/portal/items?new=1" target="_blank" style={{ display: 'block', padding: '8px 10px', color: 'var(--brand)', fontWeight: 600, fontSize: 13, borderTop: '1px solid var(--line)' }}>+ Add new item</a>
                    </div>)}
                </td>
                <td style={{ padding: '4px 2px' }}><input style={cell} type="number" min="1" step="1" value={l.qty} onChange={e => set(i, { qty: Number(e.target.value) })} /></td>
                <td style={{ padding: '4px 2px' }}><input style={cell} type="number" min="0" step="0.01" value={l.unit_price} onChange={e => set(i, { unit_price: Number(e.target.value) })} /></td>
                <td style={{ padding: '4px 2px' }}>
                  <select style={cell} value={l.tax_pct} onChange={e => set(i, { tax_pct: Number(e.target.value) })}>
                    {[0, 5, 12, 18, 28].map(r => <option key={r} value={r}>{r}%</option>)}
                  </select></td>
                <td className="sm" style={{ textAlign: 'right', fontWeight: 600 }}>{inr(l.qty * l.unit_price)}</td>
                <td><button type="button" aria-label="Remove line" onClick={() => setLines(ls => ls.length > 1 ? ls.filter((_, j) => j !== i) : ls)} style={{ border: 'none', background: 'none', color: '#E52D22', fontSize: 18, cursor: 'pointer' }}>×</button></td>
              </tr>))}
          </tbody>
        </table>
        <div style={{ display: 'flex', gap: 10, marginTop: 10, flexWrap: 'wrap' }}>
          <button type="button" className="btn sec sm" onClick={() => setLines(ls => [...ls, { description: '', qty: 1, unit_price: 0, tax_pct: 18 }])}>+ Add new row</button>
          <select style={{ width: 'auto', margin: 0, padding: '6px 10px', fontSize: 13 }} value="" onChange={e => addPlan(e.target.value)}>
            <option value="">+ Add from membership plans</option>
            {plans.map((p: any) => <option key={p.id} value={p.id}>{p.name} - Rs {Number(p.price).toLocaleString('en-IN')}</option>)}
          </select>
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 280px', gap: 20, marginTop: 20 }}>
          <div><label>Customer notes</label><textarea name="notes" rows={4} value={notes} onChange={e => setNotes(e.target.value)} style={{ width: '100%' }} /></div>
          <div style={{ background: '#F7F7FA', borderRadius: 12, padding: 14, fontSize: 14 }}>
            <Row l="Sub total" v={inr(sub)} />
            <div className="row" style={{ justifyContent: 'space-between', margin: '8px 0' }}>
              <span>Discount (Rs)</span><input name="discount" type="number" min="0" step="0.01" value={discount} onChange={e => setDiscount(Number(e.target.value))} style={{ width: 90, margin: 0, padding: '5px 8px', textAlign: 'right' }} />
            </div>
            {Object.entries(taxByRate).map(([r, v]) => <Row key={r} l={`GST ${r}%`} v={inr(v)} />)}
            <div style={{ borderTop: '1px solid var(--line)', marginTop: 8, paddingTop: 8 }}><Row l={<b>Total</b>} v={<b style={{ fontSize: 17 }}>{inr(total)}</b>} /></div>
          </div>
        </div>
        <div style={{ display: 'flex', gap: 10, marginTop: 22, borderTop: '1px solid var(--line)', paddingTop: 16 }}>
          <button name="intent" value="draft" className="btn sec">Save as draft</button>
          <button name="intent" value="send" className="btn">Save and send</button>
          <a href="/portal/invoices" className="btn sec" style={{ marginLeft: 'auto' }}>Cancel</a>
        </div>
      </div>
      <div style={{ position: 'sticky', top: 16 }}>
        <div className="sm mut" style={{ marginBottom: 8, fontWeight: 600, textTransform: 'uppercase', fontSize: 12, letterSpacing: '.04em' }}>Live preview</div>
        <div style={{ background: '#fff', borderRadius: 4, boxShadow: '0 2px 14px rgba(0,0,0,.12)', padding: 28, fontSize: 12.5, minHeight: 520 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between' }}>
            <div><div style={{ fontWeight: 800, fontSize: 16, color: 'var(--brand)' }}>{tenant.display_name}</div>
              <div className="mut" style={{ whiteSpace: 'pre-line', marginTop: 4 }}>{tenant.address}{tenant.gstin ? `\nGSTIN ${tenant.gstin}` : ''}</div></div>
            <div style={{ textAlign: 'right' }}><div style={{ fontSize: 24, fontWeight: 300, letterSpacing: '.08em' }}>INVOICE</div><div className="mut"># will be assigned on save</div></div>
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 22 }}>
            <div><div className="mut" style={{ fontSize: 11 }}>Bill to</div><b>{member ? member.full_name : 'Select a customer'}</b><div className="mut">{member?.phone}</div></div>
            <div style={{ textAlign: 'right' }}><div>Date: {new Date(issued).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}</div><div>Due: {new Date(due).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}</div></div>
          </div>
          <table style={{ width: '100%', marginTop: 20, borderCollapse: 'collapse' }}>
            <thead><tr style={{ background: '#3C3C43', color: '#fff', textAlign: 'left' }}><th style={{ padding: 6 }}>Item</th><th>Qty</th><th>Rate</th><th style={{ textAlign: 'right', paddingRight: 6 }}>Amount</th></tr></thead>
            <tbody>{lines.filter(l => l.description || l.unit_price).map((l, i) => (
              <tr key={i} style={{ borderBottom: '1px solid #eee' }}><td style={{ padding: 6 }}>{l.description || 'Item'}<div className="mut" style={{ fontSize: 11 }}>GST {l.tax_pct}%</div></td><td>{l.qty}</td><td>{inr(l.unit_price)}</td><td style={{ textAlign: 'right', paddingRight: 6 }}>{inr(l.qty * l.unit_price)}</td></tr>))}</tbody>
          </table>
          <div style={{ marginLeft: 'auto', width: 220, marginTop: 14 }}>
            <Row l="Sub total" v={inr(sub)} />
            {disc > 0 && <Row l="Discount" v={'- ' + inr(disc)} />}
            {Object.entries(taxByRate).map(([r, v]) => <Row key={r} l={`GST ${r}%`} v={inr(v)} />)}
            <div style={{ background: '#F2F2F7', padding: '6px 8px', marginTop: 6 }}><Row l={<b>Total</b>} v={<b>{inr(total)}</b>} /></div>
            <div style={{ padding: '6px 8px' }}><Row l={<b>Balance due</b>} v={<b>{inr(total)}</b>} /></div>
          </div>
          <div className="mut" style={{ marginTop: 24 }}>{notes}</div>
        </div>
      </div>
    </form>
  );
}
function Row({ l, v }: any) { return <div style={{ display: 'flex', justifyContent: 'space-between', padding: '2px 0' }}><span>{l}</span><span>{v}</span></div>; }
