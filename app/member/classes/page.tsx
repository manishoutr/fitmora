'use client';
import { useState } from 'react';
import { TabBar, useApi, Loading } from '../ui';
export default function Classes() {
  const { data, err } = useApi('/api/v1/member/classes');
  const [busy, setBusy] = useState('');
  if (!data) return <Loading />;
  if (data.locked) return (<div><div className="mobhead"><div className="big">Classes</div></div><div style={{ padding: '40px 24px', textAlign: 'center' }}><div style={{ fontSize: 34 }}>🔒</div><p className="mut" style={{ marginTop: 10 }}>This feature isn't available at your gym yet. Ask the front desk.</p></div><TabBar /></div>);
  async function toggle(id: string) {
    setBusy(id);
    await fetch('/api/v1/member/classes/book', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ class_session_id: id }) });
    location.reload();
  }
  return (
    <div>
      <div className="mobhead"><div className="big">Classes</div><div className="mut sm">Book or cancel a spot</div></div>
      <div style={{ padding: '0 18px' }}>
        {data.classes.length === 0 && <div className="card" style={{ marginTop: 14 }}><p className="sm mut">No upcoming classes scheduled yet.</p></div>}
        {data.classes.map((c: any) => (
          <div className="card" key={c.id} style={{ marginTop: 12 }}>
            <div className="row" style={{ justifyContent: 'space-between' }}>
              <div>
                <b>{c.name}</b>
                <div className="sm mut">{new Date(c.starts_at).toLocaleString('en-IN', { weekday: 'long', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}</div>
                <div className="sm mut">{c.instructor || 'Gym instructor'} - {c.booked}/{c.capacity} booked</div>
              </div>
              <button className={`btn sm ${c.my_status === 'booked' ? 'sec' : ''}`} disabled={busy === c.id} onClick={() => toggle(c.id)}>
                {c.my_status === 'booked' ? 'Cancel' : c.my_status === 'waitlisted' ? 'Waitlisted' : Number(c.booked) >= c.capacity ? 'Join waitlist' : 'Book'}
              </button>
            </div>
          </div>))}
      </div>
      <TabBar />
    </div>
  );
}
