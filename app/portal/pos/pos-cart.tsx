'use client';
import { useState } from 'react';
import { posSale } from '../actions';

type Item = { id: string; name: string; rate: number; tax_pct: number; track_stock: boolean; stock_qty: number; unit: string };
type Line = { item: Item; qty: number };

export function PosCart({ items, members }: { items: Item[]; members: { id: string; full_name: string; member_number: string }[] }) {
  const [cart, setCart] = useState<Line[]>([]);
  const [term, setTerm] = useState('');
  const [memberId, setMemberId] = useState('');
  const [method, setMethod] = useState('cash');
  const [discount, setDiscount] = useState(0);
  const [busy, setBusy] = useState(false);

  const add = (it: Item) => {
    setCart((c) => {
      const ex = c.find((l) => l.item.id === it.id);
      const inCart = ex ? ex.qty : 0;
      if (it.track_stock && inCart + 1 > it.stock_qty) return c;
      return ex ? c.map((l) => l.item.id === it.id ? { ...l, qty: l.qty + 1 } : l) : [...c, { item: it, qty: 1 }];
    });
  };
  const setQty = (id: string, qty: number) => setCart((c) => qty <= 0 ? c.filter((l) => l.item.id !== id) : c.map((l) => l.item.id === id ? { ...l, qty: Math.min(qty, l.item.track_stock ? l.item.stock_qty : 999) } : l));

  const sub = cart.reduce((s, l) => s + l.qty * l.item.rate, 0);
  const disc = Math.min(discount, sub);
  const tax = cart.reduce((s, l) => s + (l.qty * l.item.rate * l.item.tax_pct) / 100, 0) * (sub ? (sub - disc) / sub : 1);
  const total = sub - disc + tax;
  const fmt = (n: number) => 'Rs ' + n.toLocaleString('en-IN', { maximumFractionDigits: 2 });
  const shown = items.filter((i) => !term || i.name.toLowerCase().includes(term.toLowerCase()));

  return (
    <div className="grid c2" style={{ gridTemplateColumns: '1.1fr 1fr', alignItems: 'start' }}>
      <div className="card">
        <input placeholder="Search items" value={term} onChange={(e) => setTerm(e.target.value)} style={{ marginBottom: 12 }} />
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill,minmax(150px,1fr))', gap: 10 }}>
          {shown.map((it) => {
            const out = it.track_stock && it.stock_qty <= 0;
            return (
              <button key={it.id} type="button" disabled={out} onClick={() => add(it)}
                style={{ textAlign: 'left', padding: 14, borderRadius: 12, border: '1px solid var(--line)', background: out ? 'var(--panel2)' : '#fff', cursor: out ? 'not-allowed' : 'pointer', opacity: out ? 0.55 : 1 }}>
                <b className="sm" style={{ display: 'block' }}>{it.name}</b>
                <span className="sm mut">{fmt(it.rate)} · GST {it.tax_pct}%</span>
                {it.track_stock && <span className="badge" style={{ display: 'block', marginTop: 6, color: it.stock_qty <= 0 ? 'var(--bad)' : undefined }}>{it.stock_qty > 0 ? `${it.stock_qty} in stock` : 'out of stock'}</span>}
              </button>
            );
          })}
          {shown.length === 0 && <p className="sm mut">No items match.</p>}
        </div>
      </div>
      <div className="card">
        <h3 style={{ marginBottom: 10 }}>Bill</h3>
        {cart.length === 0 && <p className="sm mut">Tap items to add them to the bill.</p>}
        {cart.map((l) => (
          <div key={l.item.id} className="row" style={{ justifyContent: 'space-between', padding: '8px 0', borderBottom: '1px solid var(--line)' }}>
            <div style={{ flex: 1 }}><b className="sm">{l.item.name}</b><div className="mut sm">{fmt(l.item.rate)}</div></div>
            <div className="row" style={{ gap: 6 }}>
              <button type="button" className="btn sec sm" onClick={() => setQty(l.item.id, l.qty - 1)}>-</button>
              <b className="sm" style={{ minWidth: 22, textAlign: 'center' }}>{l.qty}</b>
              <button type="button" className="btn sec sm" onClick={() => setQty(l.item.id, l.qty + 1)}>+</button>
            </div>
            <b className="sm" style={{ minWidth: 74, textAlign: 'right' }}>{fmt(l.qty * l.item.rate)}</b>
          </div>
        ))}
        <div style={{ marginTop: 12 }}>
          <label>Member (optional - walk-in if blank)</label>
          <select value={memberId} onChange={(e) => setMemberId(e.target.value)}>
            <option value="">Walk-in customer</option>
            {members.map((m) => <option key={m.id} value={m.id}>{m.full_name} ({m.member_number})</option>)}
          </select>
          <div className="grid c2 keep2" style={{ marginTop: 4 }}>
            <div><label>Discount (Rs)</label><input type="number" min="0" step="0.01" value={discount} onChange={(e) => setDiscount(Math.max(0, Number(e.target.value) || 0))} /></div>
            <div><label>Paid by</label><select value={method} onChange={(e) => setMethod(e.target.value)}>
              <option value="cash">Cash</option><option value="upi">UPI</option><option value="card">Card</option><option value="bank">Bank transfer</option>
            </select></div>
          </div>
        </div>
        <div style={{ marginTop: 14, borderTop: '1px solid var(--line)', paddingTop: 10 }}>
          <div className="row" style={{ justifyContent: 'space-between' }}><span className="sm mut">Subtotal</span><b className="sm">{fmt(sub)}</b></div>
          {disc > 0 && <div className="row" style={{ justifyContent: 'space-between' }}><span className="sm mut">Discount</span><b className="sm">-{fmt(disc)}</b></div>}
          <div className="row" style={{ justifyContent: 'space-between' }}><span className="sm mut">GST</span><b className="sm">{fmt(tax)}</b></div>
          <div className="row" style={{ justifyContent: 'space-between', marginTop: 6 }}><span>Total</span><b style={{ fontSize: 22 }}>{fmt(total)}</b></div>
        </div>
        <form action={async (fd) => { setBusy(true); await posSale(fd); }} style={{ marginTop: 14 }}>
          <input type="hidden" name="cart" value={JSON.stringify(cart.map((l) => ({ item_id: l.item.id, qty: l.qty })))} />
          <input type="hidden" name="member_id" value={memberId} />
          <input type="hidden" name="method" value={method} />
          <input type="hidden" name="discount" value={disc} />
          <button className="btn" disabled={cart.length === 0 || busy} style={{ width: '100%', padding: 14, fontSize: 16 }}>
            {busy ? 'Charging...' : `Charge ${fmt(total)}`}
          </button>
        </form>
        <p className="sm mut" style={{ marginTop: 8 }}>Creates a paid GST invoice and drops stock for tracked items.</p>
      </div>
    </div>
  );
}
