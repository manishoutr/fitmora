'use server';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { q } from '../../lib/db';
import { verifyPassword, createSession } from '../../lib/auth';

const LOCK_AFTER = 5;
const LOCK_WINDOW_MIN = 10;

export async function login(prev: any, fd: FormData) {
  const email = String(fd.get('email') || '').trim().toLowerCase().slice(0, 200);
  const password = String(fd.get('password') || '');
  if (!email || !password) return { error: 'Enter email and password.' };
  // Brute-force protection: 5 failed tries in 10 minutes locks the account briefly.
  const fails = (await q(`SELECT count(*)::int AS c, max(at) AS last FROM login_attempts WHERE email=$1 AND NOT ok AND at > now() - make_interval(mins => $2)`, [email, LOCK_WINDOW_MIN])).rows[0];
  if (fails.c >= LOCK_AFTER) {
    const waitMin = Math.max(1, Math.ceil((new Date(fails.last).getTime() + LOCK_WINDOW_MIN * 60000 - Date.now()) / 60000));
    return { error: `Too many failed attempts. Try again in ${waitMin} min.` };
  }
  const r = await q('SELECT u.*, t.status AS tenant_status FROM users u LEFT JOIN tenants t ON t.id=u.tenant_id WHERE lower(u.email)=$1', [email]);
  const u = r.rows[0];
  if (!u || !verifyPassword(password, u.password_hash)) {
    await q('INSERT INTO login_attempts(email,ok) VALUES($1,false)', [email]);
    return { error: 'Wrong email or password.' };
  }
  if (u.status !== 'active') return { error: 'Account is not active.' };
  if (['suspended', 'cancelled'].includes(u.tenant_status)) return { error: "This gym's subscription is suspended. Please contact FITMORA support." };
  await q('INSERT INTO login_attempts(email,ok) VALUES($1,true)', [email]);
  await q(`DELETE FROM login_attempts WHERE email=$1 AND NOT ok`, [email]);
  const token = await createSession(u.id);
  cookies().set(process.env.SESSION_COOKIE || 'fitmora_session', token, { httpOnly: true, sameSite: 'lax', path: '/', maxAge: 60 * 60 * 24 * 30 });
  if (u.role === 'super_admin') redirect('/admin');
  if (u.role === 'member') redirect('/member');
  redirect('/portal');
}
