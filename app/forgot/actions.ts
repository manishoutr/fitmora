'use server';
import { q } from '../../lib/db';
import crypto from 'crypto';

// Demo build has no email service, so the reset link is shown on screen.
// Production: send this link by email/WhatsApp instead of returning it (PRD section 7).
export async function requestReset(prev: any, fd: FormData) {
  const email = String(fd.get('email') || '').trim().toLowerCase();
  if (!email) return { error: 'Enter your email.' };
  const u = (await q('SELECT id, status FROM users WHERE lower(email)=$1', [email])).rows[0];
  if (!u || u.status !== 'active') {
    // Do not reveal whether the account exists; show the same message.
    return { sent: true };
  }
  const token = crypto.randomBytes(24).toString('hex');
  await q(`INSERT INTO password_resets(user_id,token,expires_at) VALUES($1,$2,now()+interval '1 hour')`, [u.id, token]);
  await q(`UPDATE password_resets SET used_at=now() WHERE user_id=$1 AND used_at IS NULL AND token <> $2`, [u.id, token]);
  return { sent: true, link: '/reset/' + token };
}
