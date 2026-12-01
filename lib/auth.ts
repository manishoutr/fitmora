import crypto from 'crypto';
import { cookies } from 'next/headers';
import { q } from './db';

export function hashPassword(pw) {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(pw, salt, 64).toString('hex');
  return `scrypt:${salt}:${hash}`;
}
export function verifyPassword(pw, stored) {
  const [algo, salt, hash] = String(stored).split(':');
  if (algo !== 'scrypt') return false;
  const cand = crypto.scryptSync(pw, salt, 64);
  return crypto.timingSafeEqual(cand, Buffer.from(hash, 'hex'));
}
export async function createSession(userId) {
  const token = crypto.randomBytes(32).toString('hex');
  await q('INSERT INTO sessions(token,user_id,expires_at) VALUES($1,$2,now()+interval \'30 days\')', [token, userId]);
  return token;
}
export async function currentUser() {
  const token = cookies().get(process.env.SESSION_COOKIE || 'fitmora_session')?.value;
  if (!token) return null;
  const r = await q(`SELECT u.*, s.token FROM sessions s JOIN users u ON u.id=s.user_id
    LEFT JOIN tenants t ON t.id=u.tenant_id
    WHERE s.token=$1 AND s.revoked_at IS NULL AND s.expires_at>now() AND u.status='active'
      AND (t.id IS NULL OR t.status NOT IN ('suspended','cancelled'))`, [token]);
  return r.rows[0] || null;
}
export async function revokeSession(token) { await q('UPDATE sessions SET revoked_at=now() WHERE token=$1', [token]); }

export const STAFF_ROLES = ['gym_owner','gym_manager','receptionist','accountant','trainer'];
export const PERMS = {
  gym_owner: ['*'],
  gym_manager: ['members','plans','subscriptions','invoices','payments.record','attendance','classes','trainers','reports','announcements','settings.view'],
  receptionist: ['members','subscriptions','invoices','payments.record','attendance','classes'],
  accountant: ['invoices','payments.record','reports','credit_notes'],
  trainer: ['workouts','diet','classes.view','members.view'],
};
export function can(user, perm) {
  if (!user) return false;
  if (user.role === 'super_admin') return true;
  const p = PERMS[user.role] || [];
  if (p.includes('*')) return true;
  if (p.includes(perm)) return true;
  const head = perm.split('.')[0];
  return p.includes(head);
}
