'use client';
import { useState } from 'react';
import { TabBar, useApi, Loading } from '../ui';

export default function Settings() {
  const { data, } = useApi('/api/v1/member/settings');
  const [phone, setPhone] = useState<string | null>(null);
  const [email, setEmail] = useState<string | null>(null);
  const [msg, setMsg] = useState('');
  const [pw, setPw] = useState({ current: '', next: '', confirm: '' });
  const [pwMsg, setPwMsg] = useState('');
  if (!data) return <Loading />;
  const ph = phone === null ? data.phone : phone;
  const em = email === null ? data.email : email;

  async function saveProfile() {
    setMsg('');
    const r = await fetch('/api/v1/member/settings', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'profile', phone: ph, email: em }) });
    const j = await r.json();
    setMsg(j.ok ? 'Saved.' : (j.error || 'Could not save.'));
  }
  async function savePassword() {
    setPwMsg('');
    if (pw.next !== pw.confirm) { setPwMsg('New passwords do not match.'); return; }
    const r = await fetch('/api/v1/member/settings', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'password', current: pw.current, next: pw.next }) });
    const j = await r.json();
    setPwMsg(j.ok ? 'Password changed. Other sessions were signed out.' : (j.error || 'Could not change password.'));
    if (j.ok) setPw({ current: '', next: '', confirm: '' });
  }
  return (
    <div>
      <div className="mobhead"><div className="big">Settings</div><div className="mut sm">{data.gym}</div></div>
      <div style={{ padding: '0 18px' }}>
        <div className="card" style={{ marginTop: 14 }}>
          <b className="sm">Profile</b>
          <div className="sm mut" style={{ marginTop: 4 }}>{data.name} - member {data.number}</div>
          <label className="sm mut" style={{ display: 'block', marginTop: 12 }}>Phone</label>
          <input value={ph} onChange={(e) => setPhone(e.target.value)} />
          <label className="sm mut" style={{ display: 'block', marginTop: 10 }}>Email (sign-in)</label>
          <input value={em} onChange={(e) => setEmail(e.target.value)} />
          {msg && <p className="sm" style={{ color: msg === 'Saved.' ? 'var(--green,#1E9E44)' : '#D70015', marginTop: 8 }}>{msg}</p>}
          <button className="btn" style={{ marginTop: 14, width: '100%' }} onClick={saveProfile}>Save profile</button>
        </div>
        <div className="card" style={{ marginTop: 14 }}>
          <b className="sm">Change password</b>
          <label className="sm mut" style={{ display: 'block', marginTop: 12 }}>Current password</label>
          <input type="password" value={pw.current} onChange={(e) => setPw({ ...pw, current: e.target.value })} />
          <label className="sm mut" style={{ display: 'block', marginTop: 10 }}>New password</label>
          <input type="password" value={pw.next} onChange={(e) => setPw({ ...pw, next: e.target.value })} />
          <label className="sm mut" style={{ display: 'block', marginTop: 10 }}>Repeat new password</label>
          <input type="password" value={pw.confirm} onChange={(e) => setPw({ ...pw, confirm: e.target.value })} />
          {pwMsg && <p className="sm" style={{ color: pwMsg.startsWith('Password changed') ? 'var(--green,#1E9E44)' : '#D70015', marginTop: 8 }}>{pwMsg}</p>}
          <button className="btn" style={{ marginTop: 14, width: '100%' }} onClick={savePassword}>Change password</button>
        </div>
        <div className="card" style={{ marginTop: 14 }}>
          <b className="sm">Privacy</b>
          <p className="sm mut" style={{ marginTop: 4 }}>Your data stays with your gym. Export everything we hold about you, or ask for your account and data to be deleted.</p>
          <a href="/api/v1/member/export" className="btn sec" style={{ marginTop: 12, width: '100%', textAlign: 'center', display: 'block' }}>Download my data</a>
          {data.deletion_requested
            ? <p className="sm mut" style={{ marginTop: 10 }}>Deletion requested. Your gym will confirm within 30 days.</p>
            : <button className="btn sec" style={{ marginTop: 10, width: '100%', color: '#D70015' }} onClick={async () => {
                if (!confirm('Request account deletion? Your gym will be notified and will confirm with you.')) return;
                const r = await fetch('/api/v1/member/settings', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'delete_request' }) });
                if ((await r.json()).ok) location.reload();
              }}>Request account deletion</button>}
        </div>
        <div className="card" style={{ marginTop: 14 }}>
          <div className="row" style={{ justifyContent: 'space-between' }}>
            <span className="sm mut">App version</span><span className="sm">{data.version}</span>
          </div>
        </div>
        <form action="/logout" method="post" style={{ marginTop: 16 }}><button className="btn sec" style={{ width: '100%' }}>Sign out</button></form>
      </div>
      <TabBar />
    </div>
  );
}
