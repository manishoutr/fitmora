import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { revokeSession } from '../../lib/auth';
export async function POST() {
  const t = cookies().get(process.env.SESSION_COOKIE || 'fitmora_session')?.value;
  if (t) await revokeSession(t);
  cookies().delete(process.env.SESSION_COOKIE || 'fitmora_session');
  redirect('/');
}
