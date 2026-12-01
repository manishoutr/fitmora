'use client';
import { Logo } from '../../lib/ui';
import { useFormState } from 'react-dom';
import { requestReset } from './actions';
import Link from 'next/link';

export default function ForgotPage() {
  const [state, action] = useFormState(requestReset, {} as any);
  return (
    <div style={{ minHeight: '100vh', display: 'grid', placeItems: 'center' }}>
      <div className="card" style={{ width: 380 }}>
        <Link href="/"><Logo /></Link>
        <h2 style={{ margin: '18px 0 4px' }}>Reset password</h2>
        <p className="mut sm">Forgot your password, or signing in for the first time? Enter the email your gym registered you with.</p>
        {state?.sent && (
          <div className="flash ok" style={{ marginTop: 14 }}>
            If that email is registered, a reset link is ready.
            {state.link && <> Demo build: <Link href={state.link} style={{ fontWeight: 700 }}>open your reset link</Link> (normally sent by email/WhatsApp).</>}
          </div>
        )}
        {state?.error && <div className="flash err" style={{ marginTop: 14 }}>{state.error}</div>}
        <form action={action}>
          <label>Email</label><input name="email" type="email" required placeholder="you@gym.com" />
          <button className="btn" style={{ width: '100%', marginTop: 18 }}>Send reset link</button>
        </form>
        <p className="mut sm" style={{ marginTop: 16 }}><Link href="/login" style={{ color: 'var(--brand)' }}>Back to sign in</Link></p>
      </div>
    </div>
  );
}
