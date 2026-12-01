'use server';
import { q, tx } from '../../../lib/db';
import { hashPassword } from '../../../lib/auth';
import { redirect } from 'next/navigation';

export async function setPassword(prev: any, fd: FormData) {
  const token = String(fd.get('token') || '');
  const pw = String(fd.get('password') || '');
  const pw2 = String(fd.get('password2') || '');
  if (pw.length < 8) return { error: 'Use at least 8 characters.' };
  if (pw !== pw2) return { error: 'Passwords do not match.' };
  let ok = false;
  await tx(async (c) => {
    const r = (await c.query(`UPDATE password_resets SET used_at=now()
      WHERE token=$1 AND used_at IS NULL AND expires_at > now() RETURNING user_id`, [token])).rows[0];
    if (!r) return;
    await c.query('UPDATE users SET password_hash=$1 WHERE id=$2', [hashPassword(pw), r.user_id]);
    await c.query('UPDATE sessions SET revoked_at=now() WHERE user_id=$1 AND revoked_at IS NULL', [r.user_id]);
    ok = true;
  });
  if (!ok) return { error: 'This reset link is invalid or has expired. Request a new one.' };
  redirect('/login?reset=1');
}
