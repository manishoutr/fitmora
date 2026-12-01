import { currentUser } from '../../lib/auth';
import { redirect } from 'next/navigation';
import { StaffShell } from '../../lib/ui';
const NAV = [
  { href: '/admin', key: 'dash', label: 'Overview', group: 'Platform', icon: 'dashboard' },
  { href: '/admin/tenants', key: 'tenants', label: 'Tenants', group: 'Tenants', icon: 'building' },
  { href: '/admin/plans', key: 'plans', label: 'SaaS plans', group: 'SaaS billing', icon: 'layers' },
  { href: '/admin/subscriptions', key: 'subs', label: 'Gym subscriptions', group: 'SaaS billing', icon: 'renew' },
  { href: '/admin/billing', key: 'billing', label: 'Subscription invoices', group: 'SaaS billing', icon: 'invoice' },
  { href: '/admin/support', key: 'support', label: 'Support tickets', group: 'Tenants', icon: 'ticket' },
  { href: '/admin/leads', key: 'leads', label: 'Leads', group: 'Tenants', icon: 'megaphone' },
  { href: '/admin/audit', key: 'audit', label: 'Audit log', group: 'Settings & audit', icon: 'shield' },
];
export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const u = await currentUser();
  if (!u || u.role !== 'super_admin') redirect('/login');
  return <StaffShell tenant={{ primary_color: '#007AFF', accent_color: '#34C759', display_name: 'FITMORA' }} user={u} section="" nav={NAV}>{children}</StaffShell>;
}
