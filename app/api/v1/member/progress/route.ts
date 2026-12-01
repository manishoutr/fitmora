import { NextRequest, NextResponse } from 'next/server';
import { q } from '../../../../../lib/db';
import { apiMember } from '../../../../../lib/memberApi';

export async function GET() {
  const ctx = await apiMember(); if ('error' in ctx) return ctx.error;
  const { member } = ctx;
  const rows = (await q(
    `SELECT at AS measured_on, kind, value FROM member_metrics WHERE member_id=$1 AND kind IN ('weight_kg','waist_cm') ORDER BY at DESC LIMIT 120`,
    [member.id])).rows;
  // pivot kinds into entry rows keyed by date
  const byDate: Record<string, any> = {};
  for (const r of rows) {
    const d = new Date(r.measured_on).toISOString().slice(0, 10);
    byDate[d] = byDate[d] || { measured_on: d };
    byDate[d][r.kind] = Number(r.value);
  }
  const entries = Object.values(byDate).sort((a: any, b: any) => (a.measured_on < b.measured_on ? 1 : -1)).slice(0, 60);
  const checkins = (await q(
    `SELECT count(DISTINCT at::date) AS c FROM attendance_events WHERE member_id=$1 AND result='ok' AND at > now() - interval '90 days'`,
    [member.id])).rows[0];
  return NextResponse.json({ entries, checkins_90d: Number(checkins.c) });
}

export async function POST(req: NextRequest) {
  const ctx = await apiMember(); if ('error' in ctx) return ctx.error;
  const { member } = ctx;
  let body: any;
  try { body = await req.json(); } catch { return NextResponse.json({ error: 'invalid JSON' }, { status: 400 }); }
  const weight = body.weight_kg != null && body.weight_kg !== '' ? Number(body.weight_kg) : null;
  const waist = body.waist_cm != null && body.waist_cm !== '' ? Number(body.waist_cm) : null;
  const on = body.measured_on && /^\d{4}-\d{2}-\d{2}$/.test(body.measured_on) ? body.measured_on : new Date().toISOString().slice(0, 10);
  if ((weight == null || weight < 20 || weight > 400) && (waist == null || waist < 30 || waist > 300))
    return NextResponse.json({ error: 'Enter a valid weight (20-400 kg) or waist (30-300 cm).' }, { status: 400 });
  if (weight != null) await q(
    `INSERT INTO member_metrics(tenant_id, member_id, kind, value, at) VALUES($1,$2,'weight_kg',$3,$4)`,
    [member.tenant_id, member.id, weight, on]);
  if (waist != null) await q(
    `INSERT INTO member_metrics(tenant_id, member_id, kind, value, at) VALUES($1,$2,'waist_cm',$3,$4)`,
    [member.tenant_id, member.id, waist, on]);
  return NextResponse.json({ ok: true });
}
