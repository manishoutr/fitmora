import { q } from './db';

// Shared check-in logic used by the portal server action and the JSON API
// route behind the camera scanner. Returns a result code and a human message.
// Expiry warning: when the active membership ends within 7 days the success
// message says so, so the front desk can prompt a renewal on the spot.
export async function doCheckIn(tenantId: string, actor: any, token: string, source: string) {
  token = String(token || '').trim();
  let result = 'denied_expired';
  let msg = 'Unknown QR token.';
  let member: any = null;
  let expiresIn: number | null = null;
  if (!token) return { result: 'denied_expired', msg, member, expires_in: expiresIn };
  const cred = (await q(
    `SELECT ac.*, m.full_name, m.id AS mid FROM attendance_credentials ac
     JOIN members m ON m.id=ac.member_id
     WHERE ac.token=$1 AND ac.tenant_id=$2 AND ac.active`, [token, tenantId])).rows[0];
  if (cred) {
    member = { id: cred.mid, name: cred.full_name };
    const sub = (await q(
      `SELECT * FROM member_subscriptions WHERE member_id=$1 AND tenant_id=$2
       AND status='active' AND current_date BETWEEN starts_on AND ends_on
       ORDER BY ends_on DESC LIMIT 1`, [cred.mid, tenantId])).rows[0];
    const recent = await q(
      `SELECT id FROM attendance_events WHERE member_id=$1 AND kind='check_in'
       AND result='ok' AND at > now() - interval '4 hours'`, [cred.mid]);
    if (!sub) { result = 'denied_expired'; msg = 'No active membership.'; }
    else if (recent.rowCount > 0) { result = 'denied_duplicate'; msg = 'Already checked in within 4 hours.'; }
    else {
      result = 'ok';
      expiresIn = Math.round((new Date(sub.ends_on).getTime() - Date.now()) / 86400000);
      msg = 'Welcome, ' + cred.full_name + '!';
      if (expiresIn !== null && expiresIn <= 7) {
        msg += ` Membership expires in ${expiresIn} day${expiresIn === 1 ? '' : 's'}.`;
      }
    }
    await q(
      `INSERT INTO attendance_events(tenant_id,member_id,branch_id,kind,source,result,actor_id)
       VALUES($1,$2,$3,$4,$5,$6,$7)`,
      [tenantId, cred.mid, actor.branch_id, 'check_in', source, result, actor.id]);
  }
  return { result, msg, member, expires_in: expiresIn };
}
