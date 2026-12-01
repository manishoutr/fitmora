import { NextResponse } from 'next/server';
import { q } from '../../../lib/db';
import { audit } from '../../../lib/audit';
export async function POST(req: Request) {
  const b = await req.json().catch(() => null);
  if (!b || !b.name || !b.gym_name || !b.phone || !b.consent)
    return NextResponse.json({ error: 'Name, gym name, phone and consent are required.' }, { status: 400 });
  const r = await q(`INSERT INTO leads(name,gym_name,city,size,phone,email,requirement,consent,source) VALUES($1,$2,$3,$4,$5,$6,$7,$8,'website') RETURNING id`,
    [b.name, b.gym_name, b.city || null, b.size || null, b.phone, b.email || null, b.requirement || null, !!b.consent]);
  await audit({ action: 'lead.created', entity: 'leads', entityId: r.rows[0].id, after: { gym_name: b.gym_name, source: 'website' } });
  return NextResponse.json({ ok: true });
}
