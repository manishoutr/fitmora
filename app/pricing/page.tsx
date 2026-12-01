import Link from 'next/link';
import { Logo } from '../../lib/ui';
import { q } from '../../lib/db';
import { FEATURE_CATALOG, CATEGORIES } from '../../lib/entitlements';
export const dynamic = 'force-dynamic';
export default async function Pricing() {
  const plans = (await q('SELECT * FROM saas_plans WHERE active ORDER BY sort, annual_price')).rows;
  const addons = (await q('SELECT * FROM saas_addons WHERE active ORDER BY sort')).rows;
  const inr = (n: any) => 'Rs ' + Number(n).toLocaleString('en-IN');
  const has = (p: any, k: string) => !!p.features?.[k];
  // features that a plan adds on top of the previous plan in the list
  const fresh = (i: number) => FEATURE_CATALOG.filter(f => has(plans[i], f.key) && (i === 0 || !has(plans[i - 1], f.key)));
  const lim = (v: any, one: string, many: string) => v === null || v === undefined ? 'Unlimited ' + many : `${Number(v).toLocaleString('en-IN')} ${Number(v) === 1 ? one : many}`;
  const th: any = { textAlign: 'left', padding: '12px 14px', fontSize: 14 };
  return (
    <div className="wrap">
      <nav className="topnav"><Link href="/"><Logo /></Link>
        <div className="navlinks"><Link href="/features">Features</Link><Link href="/demo">Book a demo</Link><Link href="/login" className="btn sm">Sign in</Link></div></nav>
      <section className="section">
        <h2>Pricing per gym</h2>
        <p className="sub">One price per gym, not per member. Annual billing recommended. Prices are before GST.</p>
        <div className="grid c3" style={{ alignItems: 'stretch' }}>
          {plans.map((p: any, i: number) => (
            <div key={p.code} className="card" style={{ display: 'flex', flexDirection: 'column', ...(p.badge === 'Most popular' ? { boxShadow: '0 0 0 2px var(--brand)' } : {}) }}>
              <div className="row" style={{ justifyContent: 'space-between' }}><h3 style={{ margin: 0 }}>{p.name}</h3>{p.badge && <span className="pill info">{p.badge}</span>}</div>
              <p className="sm" style={{ margin: '4px 0 12px', minHeight: 40 }}>{p.tagline}</p>
              <div className="price">{inr(p.monthly_price)}<span className="sm mut">/month</span></div>
              <div className="sm mut">or {inr(p.annual_price)}/year, save {inr(Number(p.monthly_price) * 12 - Number(p.annual_price))}</div>
              <div style={{ background: '#F2F2F7', borderRadius: 12, padding: '10px 14px', margin: '16px 0', fontSize: 13.5, lineHeight: 1.8 }}>
                <b>{lim(p.member_limit, 'active member', 'active members')}</b><br />
                {lim(p.location_limit, 'location', 'locations')} · {lim(p.staff_limit, 'staff account', 'staff accounts')}
              </div>
              <div style={{ flex: 1 }}>
                {i > 0 && <div style={{ fontWeight: 700, fontSize: 14, margin: '0 0 10px' }}>Everything in {plans[i - 1].name}, plus:</div>}
                {CATEGORIES.map(c => {
                  const items = fresh(i).filter(f => f.category === c);
                  if (!items.length) return null;
                  return (
                    <div key={c} style={{ marginBottom: 12 }}>
                      <div className="mut" style={{ fontSize: 11, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '.06em', marginBottom: 4 }}>{c}</div>
                      {items.map(f => <div key={f.key} className="sm" style={{ display: 'flex', gap: 8, padding: '2px 0' }}><span style={{ color: '#1E9E44', fontWeight: 700 }}>✓</span><span>{f.label}</span></div>)}
                    </div>);
                })}
              </div>
              <Link href="/demo" className="btn" style={{ marginTop: 14, width: '100%', textAlign: 'center' }}>Book a demo</Link>
            </div>
          ))}
        </div>

        <h3 style={{ margin: '44px 0 12px' }}>Compare plans</h3>
        <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse' }}>
            <thead><tr style={{ background: '#F7F7FA' }}><th style={{ ...th, width: '40%' }}></th>{plans.map((p: any) => <th key={p.code} style={{ ...th, textAlign: 'center' }}>{p.name}</th>)}</tr></thead>
            <tbody>
              <tr><td colSpan={4} style={{ ...th, fontSize: 11, textTransform: 'uppercase', letterSpacing: '.06em', color: 'var(--mut)', background: '#FAFAFC' }}>Pricing and limits</td></tr>
              {[
                ['Monthly price', (p: any) => inr(p.monthly_price)],
                ['Annual price', (p: any) => inr(p.annual_price)],
                ['Active members', (p: any) => lim(p.member_limit, 'member', 'members')],
                ['Locations', (p: any) => lim(p.location_limit, 'location', 'locations')],
                ['Staff accounts', (p: any) => lim(p.staff_limit, 'account', 'accounts')],
              ].map(([l, fn]: any) => (
                <tr key={l} style={{ borderTop: '1px solid var(--line)' }}><td className="sm" style={{ padding: '10px 14px' }}>{l}</td>{plans.map((p: any) => <td key={p.code} className="sm" style={{ textAlign: 'center', fontWeight: 600 }}>{fn(p)}</td>)}</tr>))}
              {CATEGORIES.map(c => {
                const fs = FEATURE_CATALOG.filter(f => f.category === c);
                if (!fs.length) return null;
                return [
                  <tr key={c}><td colSpan={4} style={{ ...th, fontSize: 11, textTransform: 'uppercase', letterSpacing: '.06em', color: 'var(--mut)', background: '#FAFAFC', borderTop: '1px solid var(--line)' }}>{c}</td></tr>,
                  ...fs.map(f => (
                    <tr key={f.key} style={{ borderTop: '1px solid var(--line)' }}><td className="sm" style={{ padding: '10px 14px' }}>{f.label}</td>
                      {plans.map((p: any) => <td key={p.code} style={{ textAlign: 'center', color: has(p, f.key) ? '#1E9E44' : '#C7C7CC', fontWeight: 700 }}>{has(p, f.key) ? '✓' : '-'}</td>)}</tr>)),
                ];
              })}
            </tbody>
          </table>
        </div>

        <h3 style={{ margin: '44px 0 12px' }}>Add-ons</h3>
        <div className="card"><table className="tbl"><tbody>
          {addons.map((a: any) => <tr key={a.id}><td className="sm"><b>{a.name}</b>{a.note && <div className="mut">{a.note}</div>}</td><td className="sm" style={{ textAlign: 'right' }}>{a.price ? inr(a.price) + (a.kind === 'monthly' ? '/month' : ' one-time') : 'Quoted'}</td></tr>)}
        </tbody></table></div>
        <p className="mut sm" style={{ marginTop: 18 }}>WhatsApp Business API, SMS and payment gateway charges are billed at actual usage.</p>
      </section>
    </div>
  );
}
