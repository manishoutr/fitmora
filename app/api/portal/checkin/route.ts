import { NextResponse } from 'next/server';
import { currentUser, can } from '../../../../lib/auth';
import { doCheckIn } from '../../../../lib/attendance';
import { audit } from '../../../../lib/audit';

export const dynamic = 'force-dynamic';

// JSON check-in endpoint for the camera scanner on the attendance page.
export async function POST(req: Request) {
  const u = await currentUser();
  if (!u?.tenant_id) return NextResponse.json({ error: 'auth' }, { status: 401 });
  if (!can(u, 'attendance')) return NextResponse.json({ error: 'forbidden' }, { status: 403 });
  let body: any = {};
  try { body = await req.json(); } catch { }
  const { result, msg, member, expires_in } = await doCheckIn(u.tenant_id, u, body.token, body.source || 'qr_camera');
  await audit({ tenantId: u.tenant_id, actor: u, action: 'attendance.check_in', entity: 'attendance_events', after: { via: 'camera', result } });
  return NextResponse.json({ result, msg, member, expires_in });
}
