import { NextRequest, NextResponse } from 'next/server';
import crypto from 'crypto';
import { q } from '../../../../../lib/db';
import { hasFeature } from '../../../../../lib/entitlements';

// Biometric device webhook. A device (or its local bridge) POSTs punch events here.
// Auth: X-Device-Key header (per-device secret issued from the portal; only its sha256 hash is stored).
// Body: { events: [{ event_id, device_user_id, at }] } - batch so offline devices can sync later.
// Idempotent: (device, event_id) is unique; replays return the stored result and never double-log.

function hashKey(k: string) { return crypto.createHash('sha256').update(k).digest('hex'); }

export async function POST(req: NextRequest) {
  const key = req.headers.get('x-device-key') || '';
  if (!key) return NextResponse.json({ error: 'missing device key' }, { status: 401 });
  const device = (await q(
    `SELECT * FROM biometric_devices WHERE api_key_hash=$1 AND status='active'`, [hashKey(key)])).rows[0];
  if (!device) return NextResponse.json({ error: 'unknown or disabled device' }, { status: 401 });

  if (!(await hasFeature(device.tenant_id, 'biometric'))) return NextResponse.json({ error: 'biometric integration is not included in this gym\'s plan' }, { status: 403 });

  let body: any;
  try { body = await req.json(); } catch { return NextResponse.json({ error: 'invalid JSON' }, { status: 400 }); }
  const events = Array.isArray(body?.events) ? body.events : (body?.event_id ? [body] : []);
  if (events.length === 0) return NextResponse.json({ error: 'no events' }, { status: 400 });
  if (events.length > 500) return NextResponse.json({ error: 'max 500 events per batch' }, { status: 400 });

  const results: any[] = [];
  for (const ev of events) {
    const eventId = String(ev.event_id || '').slice(0, 80);
    const devUserId = String(ev.device_user_id || '').slice(0, 40);
    const at = new Date(ev.at);
    if (!eventId || !devUserId || isNaN(at.getTime())) {
      results.push({ event_id: ev.event_id ?? null, result: 'denied_bad_event' });
      continue;
    }

    // Idempotent insert: if this device event was already stored, return the recorded result.
    const ins = await q(
      `INSERT INTO biometric_events(tenant_id, device_id, device_event_id, device_user_id, occurred_at, result)
       VALUES($1,$2,$3,$4,$5,'pending') ON CONFLICT (device_id, device_event_id) DO NOTHING RETURNING id`,
      [device.tenant_id, device.id, eventId, devUserId, at.toISOString()]);
    if (ins.rowCount === 0) {
      const prev = (await q(
        `SELECT be.result, m.full_name FROM biometric_events be LEFT JOIN members m ON m.id=be.member_id
         WHERE be.device_id=$1 AND be.device_event_id=$2`, [device.id, eventId])).rows[0];
      results.push({ event_id: eventId, result: prev?.result || 'duplicate_replay', member: prev?.full_name || null, replayed: true });
      continue;
    }

    // Map device user -> member (same-gym enrolment only).
    const enrol = (await q(
      `SELECT e.member_id, m.full_name, m.status FROM member_biometric_enrolments e JOIN members m ON m.id=e.member_id
       WHERE e.device_id=$1 AND e.device_user_id=$2 AND e.tenant_id=$3`,
      [device.id, devUserId, device.tenant_id])).rows[0];

    let result = 'ok';
    if (!enrol) {
      result = 'denied_unknown_user';
    } else if (enrol.status !== 'active') {
      result = 'denied_suspended';
    } else {
      const sub = (await q(
        `SELECT id FROM member_subscriptions WHERE member_id=$1 AND tenant_id=$2 AND status='active'
         AND $3::date BETWEEN starts_on AND ends_on LIMIT 1`, [enrol.member_id, device.tenant_id, at.toISOString()])).rows[0];
      const recent = await q(
        `SELECT id FROM attendance_events WHERE member_id=$1 AND kind='check_in' AND result='ok'
         AND at > $2::timestamptz - interval '4 hours' AND at < $2::timestamptz + interval '4 hours'`,
        [enrol.member_id, at.toISOString()]);
      if (!sub) result = 'denied_expired';
      else if (recent.rowCount > 0) result = 'denied_duplicate';
    }

    await q(`UPDATE biometric_events SET member_id=$1, result=$2 WHERE id=$3`, [enrol?.member_id || null, result, ins.rows[0].id]);
    if (enrol) {
      await q(
        `INSERT INTO attendance_events(tenant_id, member_id, branch_id, kind, source, result, at)
         VALUES($1,$2,$3,'check_in','biometric',$4,$5)`,
        [device.tenant_id, enrol.member_id, device.branch_id, result, at.toISOString()]);
    }
    results.push({ event_id: eventId, result, member: enrol?.full_name || null });
  }

  return NextResponse.json({ ok: true, results });
}
