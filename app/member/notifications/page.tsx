'use client';
import { useEffect } from 'react';
import { TabBar, useApi, Loading } from '../ui';

export default function Notifications() {
  const { data } = useApi('/api/v1/member/notifications');
  useEffect(() => {
    if (data) fetch('/api/v1/member/notifications', { method: 'POST' }).catch(() => { });
  }, [!!data]);
  if (!data) return <Loading />;
  return (
    <div>
      <div className="mobhead"><div className="big">Notifications</div><div className="mut sm">Class updates, payments and gym announcements</div></div>
      <div style={{ padding: '0 18px' }}>
        {data.notifications.length === 0 && (
          <div className="card" style={{ marginTop: 14, padding: 22, textAlign: 'center' }}>
            <div style={{ fontSize: 26 }}>&#128276;</div>
            <b className="sm" style={{ display: 'block', marginTop: 8 }}>All caught up</b>
            <p className="sm mut" style={{ marginTop: 4 }}>Class changes, payment receipts and gym news will show here.</p>
          </div>)}
        {data.notifications.map((n: any) => (
          <div className="card" key={n.id} style={{ marginTop: 12, opacity: n.read_at ? 0.75 : 1 }}>
            <div className="row" style={{ justifyContent: 'space-between' }}>
              <b className="sm">{n.title}</b>
              {!n.read_at && <span style={{ width: 9, height: 9, borderRadius: 99, background: 'var(--accent)', display: 'inline-block' }} />}
            </div>
            <p className="sm mut" style={{ marginTop: 4 }}>{n.body}</p>
            <div className="sm mut" style={{ marginTop: 6, fontSize: 11 }}>
              {new Date(n.created_at).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}
            </div>
          </div>))}
      </div>
      <TabBar />
    </div>
  );
}
