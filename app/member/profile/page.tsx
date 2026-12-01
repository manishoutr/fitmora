'use client';
import Link from 'next/link';
import { TabBar, useApi, fmtD, fmtR, Loading } from '../ui';
export default function Profile() {
  const { data } = useApi('/api/v1/member/invoices');
  if (!data) return <Loading />;
  return (
    <div>
      <div className="mobhead"><div className="big">Profile and invoices</div></div>
      <div style={{ padding: '0 18px' }}>
        {data.invoices.length === 0 && <div className="card" style={{ marginTop: 14 }}><p className="sm mut">No invoices yet.</p></div>}
        {data.invoices.map((i: any) => (
          <div className="card" key={i.id} style={{ marginTop: 12 }}>
            <div className="row" style={{ justifyContent: 'space-between' }}>
              <b className="sm">{i.invoice_number}</b>
              <span className={`pill ${i.status === 'paid' ? 'ok' : 'warn'}`}>{i.status}</span>
            </div>
            <div className="sm mut" style={{ marginTop: 4 }}>{fmtD(i.issued_on)}</div>
            {i.lines.map((l: any, k: number) => (
              <div key={k} className="row" style={{ justifyContent: 'space-between', marginTop: 6 }}>
                <span className="sm">{l.description}</span><span className="sm">{fmtR(l.amount)}</span>
              </div>))}
            <div className="row" style={{ justifyContent: 'space-between', marginTop: 6 }}>
              <span className="sm mut">GST</span><span className="sm">{fmtR(i.tax)}</span>
            </div>
            <div className="row" style={{ justifyContent: 'space-between', marginTop: 8, paddingTop: 8, borderTop: '1px solid var(--line)' }}>
              <b className="sm">Total</b><b className="sm">{fmtR(i.total)}</b>
            </div>
            {Number(i.total) - Number(i.amount_paid) > 0 && <div className="sm" style={{ color: 'var(--warn)', marginTop: 4 }}>Balance due: {fmtR(Number(i.total) - Number(i.amount_paid))}</div>}
          </div>))}
        <Link href="/member/settings" className="card" style={{ marginTop: 14, display: 'flex', justifyContent: 'space-between', textDecoration: 'none', color: 'inherit' }}>
          <b className="sm">Settings</b><span className="sm mut">profile, password, sign out</span>
        </Link>
        <form action="/logout" method="post" style={{ marginTop: 18 }}><button className="btn sec" style={{ width: '100%' }}>Sign out</button></form>
      </div>
      <TabBar />
    </div>
  );
}
