import Link from 'next/link';
import { NavLinks } from './navlinks';
import { FitmoraLogo } from './logo';

export function brandFg(hex: string): string {
  const h = (hex || '').replace('#', '');
  if (!/^[0-9a-fA-F]{6}$/.test(h)) return '#fff';
  const r = parseInt(h.slice(0, 2), 16), g = parseInt(h.slice(2, 4), 16), b = parseInt(h.slice(4, 6), 16);
  return (r * 299 + g * 587 + b * 114) / 1000 >= 150 ? '#1C1C1E' : '#fff';
}
export function Logo({ name = 'FITMORA' }: { name?: string }) {
  if (name.toUpperCase() === 'FITMORA') return <FitmoraLogo />;
  return <span className="logo">{name}</span>;
}
export function Pill({ s }: { s: string }) {
  const ok = ['active','paid','succeeded','ok','booked','delivered','Won','attended','trial'].includes(s);
  const warn = ['pending_payment','partial','pending','frozen','past_due','New','Contacted','waitlisted'].includes(s);
  const bad = ['expired','cancelled','suspended','failed','void','overdue','Lost','denied_duplicate','denied_expired','denied_suspended','no_show','terminated'].includes(s);
  return <span className={`pill ${ok ? 'ok' : warn ? 'warn' : bad ? 'bad' : 'info'}`}>{s.replace(/_/g, ' ')}</span>;
}
export function Stat({ v, l }: { v: any; l: string }) {
  return <div className="stat"><div className="v">{v}</div><div className="l">{l}</div></div>;
}
export function StaffShell({ tenant, user, section, children, nav }: any) {
  return (
    <div className="shell" style={{ ['--brand' as any]: tenant.primary_color, ['--accent' as any]: tenant.accent_color, ['--brand-fg' as any]: brandFg(tenant.primary_color) }}>
      <nav className="sidenav">
        <Link href="/portal" className="logo"><Logo name={tenant.display_name || 'GYM'} /></Link>
        <NavLinks nav={nav} />
        <div style={{ marginTop: 24, padding: '0 10px' }} className="sm mut">
          Signed in as<br /><b style={{ color: 'var(--txt)' }}>{user.full_name}</b><br />{user.role.replace(/_/g, ' ')}
          <form action="/logout" method="post" style={{ marginTop: 10 }}><button className="btn sec sm" style={{ width: '100%' }}>Sign out</button></form>
        </div>
      </nav>
      <div className="mobilenav">
        <div className="mobilenav-head">
          <Link href="/portal" className="logo" style={{ padding: 0 }}><Logo name={tenant.display_name || 'GYM'} /></Link>
          <form action="/logout" method="post"><button className="btn sec sm">Sign out</button></form>
        </div>
        <div className="mobilenav-links">
          <NavLinks nav={nav} mobile />
        </div>
      </div>
      <main className="main">{children}</main>
    </div>
  );
}

export function Bars({ points, color = 'var(--brand)', height = 120, money = false }: { points: { label: string; value: number }[]; color?: string; height?: number; money?: boolean }) {
  const W = 560, H = height, P = 8, BH = H - 46;
  const max = Math.max(1, ...points.map(p => p.value));
  const bw = (W - P * 2) / points.length;
  const fmt = (v: number) => money ? (v >= 100000 ? (v / 100000).toFixed(1) + 'L' : v >= 1000 ? Math.round(v / 1000) + 'k' : String(Math.round(v))) : String(v);
  return (
    <svg viewBox={`0 0 ${W} ${H}`} style={{ width: '100%', display: 'block' }}>
      {points.map((p, i) => {
        const h = Math.max(2, (p.value / max) * BH);
        const x = P + i * bw + bw * 0.18, y = H - 24 - h;
        return (
          <g key={i}>
            <rect x={x} y={y} width={bw * 0.64} height={h} rx={5} fill={color} opacity={p.value === 0 ? 0.18 : 0.92} />
            {p.value > 0 && <text x={x + bw * 0.32} y={y - 5} textAnchor="middle" fontSize="11" fontWeight="700" fill="var(--txt)">{fmt(p.value)}</text>}
            <text x={x + bw * 0.32} y={H - 8} textAnchor="middle" fontSize="10" fill="var(--mut)">{p.label}</text>
          </g>
        );
      })}
    </svg>
  );
}
