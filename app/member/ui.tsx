'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Ic } from '../../lib/icons';
export function TabBar({ accent = '#007AFF' }: { accent?: string }) {
  const p = usePathname();
  const tabs = [['/member', 'Home', 'home'], ['/member/workouts', 'Workout', 'dumbbell'], ['/member/classes', 'Bookings', 'calendar'], ['/member/progress', 'Progress', 'trend'], ['/member/profile', 'Profile', 'user']];
  return (
    <div className="tabbar">
      {tabs.map(([h, l, g]) => <Link key={h} href={h} className={p === h ? 'active' : ''}><span className="ti"><Ic n={g} s={21} sw={1.8} /></span>{l}</Link>)}
    </div>
  );
}
export function useApi(path: string) {
  const React = require('react');
  const [data, setData] = React.useState(null as any);
  const [err, setErr] = React.useState('');
  const load = () => {
    fetch(path).then(r => { if (r.status === 401) { location.href = '/login'; return null; } return r.json(); })
      .then(d => d && setData(d)).catch(() => setErr('Could not load. Pull to retry.'));
  };
  React.useEffect(load, [path]);
  return { data, err, reload: load };
}
export const fmtD = (d: string) => d ? new Date(d).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : '-';
export const fmtR = (n: number) => 'Rs ' + Number(n || 0).toLocaleString('en-IN');

export function Loading() {
  return <div style={{ padding: 24 }}><div className="skl" style={{ height: 34, width: '55%' }} /><div className="skl" style={{ height: 150, marginTop: 14 }} /><div className="skl" style={{ height: 90, marginTop: 12 }} /></div>;
}
