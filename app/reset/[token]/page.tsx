'use client';
import { Logo } from '../../../lib/ui';
import { useFormState } from 'react-dom';
import { setPassword } from './actions';
import { useParams } from 'next/navigation';
import Link from 'next/link';

export default function ResetPage() {
  const { token } = useParams() as any;
  const [state, action] = useFormState(setPassword, {} as any);
  return (
    <div style={{ minHeight: '100vh', display: 'grid', placeItems: 'center' }}>
      <div className="card" style={{ width: 380 }}>
        <Link href="/"><Logo /></Link>
        <h2 style={{ margin: '18px 0 4px' }}>Choose a new password</h2>
        <p className="mut sm">At least 8 characters. This signs out all your other sessions.</p>
        {state?.error && <div className="flash err" style={{ marginTop: 14 }}>{state.error}</div>}
        <form action={action}>
          <input type="hidden" name="token" value={token} />
          <label>New password</label><input name="password" type="password" required minLength={8} />
          <label>Repeat password</label><input name="password2" type="password" required minLength={8} />
          <button className="btn" style={{ width: '100%', marginTop: 18 }}>Set password</button>
        </form>
        <p className="mut sm" style={{ marginTop: 16 }}><Link href="/login" style={{ color: 'var(--brand)' }}>Back to sign in</Link></p>
      </div>
    </div>
  );
}
