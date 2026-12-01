'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Ic } from './icons';
export function NavLinks({ nav, mobile }: any) {
  const path = usePathname() || '';
  const isActive = (href: string) => href === '/portal' ? path === '/portal' : path === href || path.startsWith(href + '/');
  if (mobile) return <>{nav.map((n: any) => <Link key={n.href} href={n.href} className={isActive(n.href) ? 'active' : ''}>{n.icon && <Ic n={n.icon} s={15} />}{n.label}</Link>)}</>;
  return <>{nav.map((n: any, i: number) => (
    <span key={n.href}>
      {n.group && (i === 0 || nav[i - 1].group !== n.group) && <div className="navgroup">{n.group}</div>}
      <Link href={n.href} className={`navlink ${isActive(n.href) ? 'active' : ''}`}>{n.icon && <Ic n={n.icon} s={17} />}{n.label}</Link>
    </span>))}</>;
}
