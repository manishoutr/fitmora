import { q } from '../../../lib/db';
import { currentUser, can } from '../../../lib/auth';
import { Pill, Stat } from '../../../lib/ui';
import { redirect } from 'next/navigation';
import { hasFeature, tierFor } from '../../../lib/entitlements';
import { addDevice, toggleDevice, addEnrolment, removeEnrolment } from '../actions';
export const dynamic = 'force-dynamic';

export default async function Devices({ searchParams }: any) {
  const u = await currentUser(); if (!u?.tenant_id) redirect('/login');
  if (!can(u, 'attendance')) redirect('/portal');
  const T = u.tenant_id;
  if (!(await hasFeature(T, 'biometric'))) return (<>
    <div className="pagehead"><h1>Biometric devices</h1></div>
    <div className="card" style={{ textAlign: 'center', padding: 48 }}><div style={{ fontSize: 34 }}>&#128274;</div>
      <h3 style={{ marginTop: 8 }}>Not included in your plan</h3>
      <p style={{ marginTop: 6 }}>Fingerprint and biometric attendance is part of the {tierFor('biometric')} plan. Ask your platform admin to upgrade your gym.</p></div>
  </>);
  const [devices, enrolments, members, events, todayCount] = await Promise.all([
    q(`SELECT d.*, (SELECT max(be.occurred_at) FROM biometric_events be WHERE be.device_id=d.id) AS last_punch,
        (SELECT count(*) FROM member_biometric_enrolments e WHERE e.device_id=d.id) AS enrolled
       FROM biometric_devices d WHERE d.tenant_id=$1 ORDER BY d.created_at`, [T]),
    q(`SELECT e.*, m.full_name, m.member_number, d.name AS device_name FROM member_biometric_enrolments e
       JOIN members m ON m.id=e.member_id JOIN biometric_devices d ON d.id=e.device_id
       WHERE e.tenant_id=$1 ORDER BY m.full_name`, [T]),
    q(`SELECT id, full_name, member_number FROM members WHERE tenant_id=$1 AND status='active' ORDER BY full_name`, [T]),
    q(`SELECT be.*, m.full_name, d.name AS device_name FROM biometric_events be
       LEFT JOIN members m ON m.id=be.member_id JOIN biometric_devices d ON d.id=be.device_id
       WHERE be.tenant_id=$1 ORDER BY be.occurred_at DESC LIMIT 15`, [T]),
    q(`SELECT count(*) AS c FROM biometric_events WHERE tenant_id=$1 AND occurred_at::date=current_date AND result='ok'`, [T]),
  ]);
  const enrolledCount = enrolments.rowCount;
  const activeDevices = devices.rows.filter((d: any) => d.status === 'active').length;
  return (
    <>
      <div className="pagehead"><h1>Biometric devices</h1><span className="mut sm">Fingerprint attendance: devices, member mapping, punches</span></div>
      <div className="grid c3" style={{ marginBottom: 20 }}>
        <Stat v={activeDevices} l="Active devices" />
        <Stat v={enrolledCount} l="Members mapped" />
        <Stat v={todayCount.rows[0].c} l="Biometric check-ins today" />
      </div>
      {searchParams?.newkey && (
        <div className="flash" style={{ background: '#FFF4E0', borderLeft: '4px solid #E58A00' }}>
          <b>Device "{searchParams.devicename}" created.</b> Copy its API key now. It is shown only once:
          <div><code className="sm" style={{ wordBreak: 'break-all' }}>{searchParams.newkey}</code></div>
          <span className="sm mut">Put this in the device adapter as the X-Device-Key header. If you lose it, disable the device and create a new one.</span>
        </div>)}
      <div className="grid c2">
        <div className="card">
          <h3 style={{ marginBottom: 12 }}>Devices</h3>
          {devices.rowCount === 0 && <p className="sm mut">No devices yet. Add the gym's fingerprint device below.</p>}
          {devices.rows.map((d: any) => (
            <div key={d.id} style={{ padding: '10px 0', borderBottom: '1px solid var(--line)' }}>
              <div className="row" style={{ justifyContent: 'space-between' }}>
                <b className="sm">{d.name}</b>
                <form action={toggleDevice} style={{ display: 'inline' }}>
                  <input type="hidden" name="device_id" value={d.id} />
                  <input type="hidden" name="to" value={d.status === 'active' ? 'disabled' : 'active'} />
                  <button className="btn sec sm">{d.status === 'active' ? 'Disable' : 'Enable'}</button>
                </form>
              </div>
              <div className="sm mut" style={{ marginTop: 4 }}>
                {d.model || 'model not set'} - key {d.api_key_prefix}... - {d.enrolled} mapped
                {d.last_punch && <> - last punch {new Date(d.last_punch).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}</>}
              </div>
              <Pill s={d.status} />
            </div>))}
          <h4 style={{ margin: '14px 0 8px' }}>Add device</h4>
          <form action={addDevice}>
            <label>Device name</label><input name="name" required placeholder="e.g. Reception fingerprint reader" />
            <label style={{ marginTop: 8 }}>Brand and model</label><input name="model" placeholder="e.g. ZKTeco K40" />
            <button className="btn" style={{ marginTop: 12 }}>Create device and key</button>
          </form>
        </div>
        <div className="card">
          <h3 style={{ marginBottom: 8 }}>Member mapping</h3>
          <p className="sm mut">Maps the device's numeric user ID to a member. FITMORA stores only the number; fingerprint data never leaves the device.</p>
          {enrolments.rows.map((e: any) => (
            <div key={e.id} className="row" style={{ justifyContent: 'space-between', padding: '8px 0', borderBottom: '1px solid var(--line)' }}>
              <span className="sm"><b>{e.full_name}</b> <span className="mut">{e.member_number}</span></span>
              <span className="row" style={{ gap: 8 }}>
                <span className="sm mut">{e.device_name} - ID {e.device_user_id}</span>
                <form action={removeEnrolment}><input type="hidden" name="enrolment_id" value={e.id} /><button className="btn sec sm">Remove</button></form>
              </span>
            </div>))}
          <h4 style={{ margin: '14px 0 8px' }}>Map a member</h4>
          <form action={addEnrolment}>
            <label>Member</label>
            <select name="member_id" required>
              <option value="">Choose member</option>
              {members.rows.map((m: any) => <option key={m.id} value={m.id}>{m.full_name} ({m.member_number})</option>)}
            </select>
            <label style={{ marginTop: 8 }}>Device</label>
            <select name="device_id" required>
              <option value="">Choose device</option>
              {devices.rows.filter((d: any) => d.status === 'active').map((d: any) => <option key={d.id} value={d.id}>{d.name}</option>)}
            </select>
            <label style={{ marginTop: 8 }}>Device user ID</label>
            <input name="device_user_id" required placeholder="numeric ID on the device, e.g. 101" />
            <button className="btn" style={{ marginTop: 12 }}>Save mapping</button>
          </form>
        </div>
      </div>
      <div className="grid c2" style={{ marginTop: 16 }}>
        <div className="card">
          <h3 style={{ marginBottom: 10 }}>Recent punches</h3>
          {events.rowCount === 0 && <p className="sm mut">No punches yet. They appear here when the device sends them.</p>}
          <table className="tbl"><thead><tr><th>Member</th><th>Result</th><th>Device</th><th>Time</th></tr></thead><tbody>
            {events.rows.map((e: any) => (
              <tr key={e.id}>
                <td className="sm">{e.full_name || <span className="mut">device user {e.device_user_id}</span>}</td>
                <td><Pill s={e.result} /></td>
                <td className="sm mut">{e.device_name}</td>
                <td className="sm mut">{new Date(e.occurred_at).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}</td>
              </tr>))}
          </tbody></table>
        </div>
        <div className="card">
          <h3 style={{ marginBottom: 8 }}>How the device connects</h3>
          <p className="sm mut">Point the device or its adapter at the webhook, with the device API key in the header:</p>
          <code className="sm" style={{ display: 'block', background: 'var(--bg)', borderRadius: 10, padding: 12, wordBreak: 'break-all' }}>
            POST /api/v1/devices/checkin<br />Header: X-Device-Key: (device key)<br />{'Body: { "events": [{ "event_id": "abc123", "device_user_id": "101", "at": "2026-12-01T07:30:00+05:30" }] }'}
          </code>
          <p className="sm mut" style={{ marginTop: 10 }}>Offline punches can be sent later in one batch. Replays are safe: each event ID is stored once. ZKTeco and eSSL devices push through a small adapter; Realtime models push through their desktop software.</p>
        </div>
      </div>
    </>
  );
}
