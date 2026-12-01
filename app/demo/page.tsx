'use client';
import { Logo } from '../../lib/ui';
import { useState } from 'react';
import Link from 'next/link';
export default function Demo() {
  const [done, setDone] = useState(false); const [err, setErr] = useState('');
  async function submit(e: any) {
    e.preventDefault(); setErr('');
    const fd = new FormData(e.target);
    const body = Object.fromEntries(fd.entries());
    body.consent = String(fd.get("consent") === "on");
    const r = await fetch('/api/lead', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    if (r.ok) setDone(true); else setErr((await r.json()).error || 'Something went wrong.');
  }
  return (
    <div className="wrap">
      <nav className="topnav"><Link href="/"><Logo /></Link>
        <div className="navlinks"><Link href="/pricing">Pricing</Link><Link href="/login" className="btn sm">Sign in</Link></div></nav>
      <section className="section" style={{ maxWidth: 560, margin: '0 auto' }}>
        {done ? (
          <div className="card"><h2>Demo request received</h2><p>Thanks - we will call you to schedule a walkthrough with your gym's branding. (Lead saved to the platform CRM.)</p></div>
        ) : (
          <>
            <h2>Book a demo</h2>
            <p className="sub">Tell us about your gym. We respond within one working day.</p>
            {err && <div className="flash err">{err}</div>}
            <form onSubmit={submit} className="card">
              <label>Your name</label><input name="name" required />
              <label>Gym name</label><input name="gym_name" required />
              <label>City</label><input name="city" />
              <label>Gym size</label>
              <select name="size"><option>Under 100 members</option><option>100-300 members</option><option>300-1000 members</option><option>1000+ / multi-branch</option></select>
              <label>Phone</label><input name="phone" required />
              <label>Email</label><input name="email" type="email" />
              <label>What do you need?</label><textarea name="requirement" rows={3} placeholder="Billing, member app, attendance..." />
              <label style={{ display: 'flex', gap: 8, alignItems: 'center', color: 'var(--txt)' }}>
                <input type="checkbox" name="consent" required style={{ width: 'auto' }} /> I agree to be contacted about this demo request.
              </label>
              <button className="btn" style={{ width: '100%', marginTop: 16 }}>Request demo</button>
            </form>
          </>
        )}
      </section>
    </div>
  );
}
