import { currentUser, can } from '../../lib/auth';
import { tenantById } from '../../lib/tenant';
import { redirect } from 'next/navigation';
import { StaffShell } from '../../lib/ui';
const NAV = [
  { href: '/portal', key: 'dash', label: 'Dashboard', group: 'Overview', perm: null, icon: 'dashboard' },
  { href: '/portal/my-members', key: 'my-members', label: 'My members', group: 'Overview', perm: 'workouts', trainerOnly: true, icon: 'users' },
  { href: '/portal/reception', key: 'reception', label: 'Reception', group: 'Gym operations', perm: 'attendance', icon: 'reception' },
  { href: '/portal/members', key: 'members', label: 'Members', group: 'Gym operations', perm: 'members.view', icon: 'users' },
  { href: '/portal/plans', key: 'plans', label: 'Membership plans', group: 'Gym operations', perm: 'plans', icon: 'card' },
  { href: '/portal/attendance', key: 'attendance', label: 'Attendance', group: 'Gym operations', perm: 'attendance', icon: 'scan' },
  { href: '/portal/devices', key: 'devices', label: 'Devices', group: 'Gym operations', perm: 'attendance', icon: 'fingerprint' },
  { href: '/portal/classes', key: 'classes', label: 'Classes & bookings', group: 'Gym operations', perm: 'classes.view', icon: 'calendar' },
  { href: '/portal/exercises', key: 'exercises', label: 'Exercise library', group: 'Gym operations', perm: 'workouts', icon: 'dumbbell' },
  { href: '/portal/trainers', key: 'trainers', label: 'Trainers & PT', group: 'Gym operations', perm: 'trainers', icon: 'trainer' },
  { href: '/portal/invoices', key: 'invoices', label: 'Invoices & payments', group: 'Finance', perm: 'invoices', icon: 'invoice' },
  { href: '/portal/items', key: 'items', label: 'Items', group: 'Finance', perm: 'invoices', icon: 'tag' },
  { href: '/portal/pos', key: 'pos', label: 'Point of sale', group: 'Finance', perm: 'invoices', icon: 'box' },
  { href: '/portal/reports', key: 'reports', label: 'Reports', group: 'Finance', perm: 'reports', icon: 'chart' },
  { href: '/portal/settings', key: 'settings', label: 'Settings', group: 'Administration', perm: 'settings.view', icon: 'gear' },
];
export default async function PortalLayout({ children }: { children: React.ReactNode }) {
  const u = await currentUser();
  if (!u || !u.tenant_id || u.role === 'member') redirect('/login');
  const t = await tenantById(u.tenant_id);
  if (!t) redirect('/login');
  const nav = NAV.filter((n: any) => (!n.perm || can(u, n.perm)) && (!n.trainerOnly || u.role === 'trainer'));
  return <StaffShell tenant={t} user={u} section="" nav={nav}>{children}</StaffShell>;
}
