import { currentUser } from '../../lib/auth';
import { redirect } from 'next/navigation';
export const metadata = { title: 'Member app', manifest: '/manifest.webmanifest' };
export default async function MemberLayout({ children }: { children: React.ReactNode }) {
  const u = await currentUser();
  if (!u || u.role !== 'member') redirect('/login');
  return <div style={{ background: 'var(--bg)', minHeight: '100vh' }}><div className="mob">{children}</div></div>;
}
