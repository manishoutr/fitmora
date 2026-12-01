'use client';
import { useState } from 'react';
const StepHead = ({ n, t }: any) => (
  <div style={{ display: 'flex', alignItems: 'center', gap: 10, margin: '22px 0 12px' }}>
    <span style={{ width: 26, height: 26, borderRadius: 13, background: 'var(--brand)', color: '#fff', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', fontWeight: 700, fontSize: 14 }}>{n}</span>
    <h3 style={{ margin: 0 }}>{t}</h3>
  </div>
);
export function PlanPayFields({ plans, steps }: any) {
  const [planId, setPlanId] = useState(plans[0]?.id || '');
  const p = plans.find((x: any) => x.id === planId) || plans[0] || {};
  const total = Number(p.price || 0) + Number(p.joining_fee || 0) + Math.round(Number(p.price || 0) * Number(p.tax_pct || 0)) / 100;
  const [amount, setAmount] = useState(String(total));
  const pick = (id: string) => {
    setPlanId(id);
    const np = plans.find((x: any) => x.id === id) || {};
    setAmount(String(Number(np.price || 0) + Number(np.joining_fee || 0) + Math.round(Number(np.price || 0) * Number(np.tax_pct || 0)) / 100));
  };
  const inr = (n: number) => 'Rs ' + n.toLocaleString('en-IN');
  return (
    <>
      {steps && <StepHead n="2" t="Membership" />}
      <label>Membership plan</label>
      <select name="plan_id" value={planId} onChange={e => pick(e.target.value)}>
        {plans.map((x: any) => <option key={x.id} value={x.id}>{x.name} · {x.duration_days} days · {inr(Number(x.price) + Number(x.joining_fee || 0) + Math.round(Number(x.price) * Number(x.tax_pct)) / 100)} incl GST</option>)}
      </select>
      <label>Start date</label>
      <input name="starts_on" type="date" defaultValue={new Date().toISOString().slice(0, 10)} required />
      {steps && <StepHead n="3" t="Payment" />}
      <div className="grid c2" style={{ gap: 12 }}>
        <div>
          <label>Payment mode</label>
          <select name="method"><option value="cash">Cash</option><option value="upi">UPI</option><option value="card">Card</option><option value="bank_transfer">Bank transfer</option></select>
        </div>
        <div>
          <label>Amount received (Rs)</label>
          <input name="amount" type="number" step="0.01" min="0" value={amount} onChange={e => setAmount(e.target.value)} />
        </div>
      </div>
      <p className="sm mut" style={{ marginTop: 6 }}>Full amount marks the invoice paid and activates the membership. Enter 0 to collect later - the invoice stays open.</p>
    </>
  );
}
