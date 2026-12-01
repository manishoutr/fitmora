'use client';
import { Logo } from '../../lib/ui';
import { useFormState } from 'react-dom';
import { login } from './actions';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';

import { Suspense } from 'react';

function LoginForm() {
  const reset = useSearchParams().get('reset');
  const [state, action] = useFormState(login, {} as any);
  return (
    <div style={{ minHeight: '100vh', display: 'grid', placeItems: 'center' }}>
      <div className="card" style={{ width: 380 }}>
        <Link href="/"><Logo /></Link>
        <h2 style={{ margin: '18px 0 4px' }}>Sign in</h2>
        <p className="mut sm">Gym portal, member app or platform admin.</p>
        {state?.error && <div className="flash err" style={{ marginTop: 14 }}>{state.error}</div>}
        {reset && <div className="flash" style={{ marginTop: 14 }}>Password updated. Sign in with your new password.</div>}
        <form action={action}>
          <label>Email</label><input name="email" type="email" required placeholder="you@gym.com" />
          <label>Password</label><input name="password" type="password" required placeholder="Password" />
          <button className="btn" style={{ width: '100%', marginTop: 18 }}>Sign in</button>
        </form>
        <p className="mut sm" style={{ marginTop: 12 }}><Link href="/forgot" style={{ color: 'var(--brand)' }}>Forgot password, or first time signing in?</Link></p>
        <p className="mut sm" style={{ marginTop: 16 }}>
          Demo logins (password <b>demo1234</b>):<br />
          Platform: owner@fitmora.local<br />
          Gym owner: owner@iron-paradise.in<br />
          Member: member1@iron-paradise.in
        </p>
      </div>
    </div>
  );
}

export default function LoginPage() {
  return <Suspense><LoginForm /></Suspense>;
}
