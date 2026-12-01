import { NextResponse } from 'next/server';
import { q } from '../../../../../../lib/db';
import { hasFeature } from '../../../../../../lib/entitlements';
import { apiMember } from '../../../../../../lib/memberApi';

// Log a workout session. Body:
// { assignment_id?, day_label, completed, duration_s?,
//   logged: [{exercise_id, sets: [{kg, reps, type, done}], note?}] }
// assignment_id may be empty for an empty (unplanned) workout.
export async function POST(req: Request) {
  const ctx = await apiMember(); if ('error' in ctx) return ctx.error;
  if (!(await hasFeature(ctx.member.tenant_id, 'workout_diet'))) return NextResponse.json({ locked: true }, { status: 403 });
  let body: any = {};
  try { body = await req.json(); } catch { }
  const assignmentId = String(body.assignment_id || '');
  if (assignmentId) {
    const own = await q('SELECT id FROM workout_assignments WHERE id=$1 AND member_id=$2 AND active', [assignmentId, ctx.member.id]);
    if (own.rowCount === 0) return NextResponse.json({ error: 'assignment not found' }, { status: 404 });
  }
  const clamp = (n: any, lo: number, hi: number) => Math.max(lo, Math.min(hi, Number(n) || 0));
  const logged = Array.isArray(body.logged) ? body.logged.slice(0, 40).map((l: any) => {
    const sets = Array.isArray(l.sets) ? l.sets.slice(0, 30).map((s: any) => ({
      kg: clamp(s.kg, 0, 1000),
      reps: clamp(s.reps, 0, 500),
      type: ['normal', 'warmup', 'drop', 'failure'].includes(s.type) ? s.type : 'normal',
      done: !!s.done,
    })) : [];
    const doneSets = sets.filter((s: any) => s.done);
    return {
      exercise_id: String(l.exercise_id || ''),
      sets,
      sets_done: doneSets.length || clamp(l.sets_done, 0, 50),
      reps_done: doneSets.reduce((n: number, s: any) => n + s.reps, 0) || clamp(l.reps_done, 0, 500),
      note: String(l.note || '').slice(0, 200),
    };
  }).filter((l: any) => l.exercise_id) : [];
  if (!logged.length) return NextResponse.json({ error: 'nothing logged' }, { status: 400 });
  const volume = logged.reduce((v: number, l: any) => v + l.sets.filter((s: any) => s.done).reduce((n: number, s: any) => n + s.kg * s.reps, 0), 0);
  const duration = Math.max(0, Math.min(36000, Number(body.duration_s) || 0));
  const r = await q(
    `INSERT INTO workout_sessions(tenant_id,member_id,assignment_id,day_label,logged,completed,duration_s,volume_kg)
     VALUES($1,$2,$3,$4,$5,$6,$7,$8) RETURNING id`,
    [ctx.member.tenant_id, ctx.member.id, assignmentId || null, String(body.day_label || '').slice(0, 60) || 'Workout',
     JSON.stringify(logged), !!body.completed, duration || null, volume || null]);
  return NextResponse.json({ ok: true, id: r.rows[0].id, volume_kg: volume });
}
