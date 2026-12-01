import { NextResponse } from 'next/server';
import { q } from '../../../../../lib/db';
import { hasFeature } from '../../../../../lib/entitlements';
import { apiMember } from '../../../../../lib/memberApi';
export async function GET() {
  const ctx = await apiMember(); if ('error' in ctx) return ctx.error;
  if (!(await hasFeature(ctx.member.tenant_id, 'workout_diet'))) return NextResponse.json({ locked: true, feature: 'workout_diet' });
  const a = (await q(`SELECT wa.id, wt.name, wt.split, u.full_name AS trainer FROM workout_assignments wa
    JOIN workout_templates wt ON wt.id=wa.template_id LEFT JOIN users u ON u.id=wa.trainer_id
    WHERE wa.member_id=$1 AND wa.active ORDER BY wa.starts_on DESC LIMIT 1`, [ctx.member.id])).rows[0];
  const recent = (await q(`SELECT id, day_label, logged, completed, at, duration_s, volume_kg FROM workout_sessions WHERE member_id=$1 ORDER BY at DESC LIMIT 10`, [ctx.member.id])).rows;
  const weekCount = (await q(`SELECT count(*) AS c FROM workout_sessions WHERE member_id=$1 AND at > now() - interval '7 days'`, [ctx.member.id])).rows[0].c;
  // Last logged values per exercise, newest session first wins.
  const previous: Record<string, any> = {};
  for (const s of recent) {
    for (const l of (s.logged as any[]) || []) {
      if (!previous[l.exercise_id]) {
        if (Array.isArray(l.sets) && l.sets.length) {
          const done = l.sets.filter((x: any) => x.done !== false);
          previous[l.exercise_id] = done.map((x: any) => `${x.kg ? x.kg + 'kg x ' : ''}${x.reps ?? 0}`).join(', ');
        } else if (l.sets_done || l.reps_done) {
          previous[l.exercise_id] = `${l.sets_done} sets x ${l.reps_done}`;
        }
      }
    }
  }
  // Exercise library for the add-exercise sheet (tenant + global).
  const library = (await q(`SELECT id, name, muscle_group, equipment, media_url FROM exercises WHERE tenant_id IS NULL OR tenant_id=$1 ORDER BY name`, [ctx.member.tenant_id])).rows;
  if (!a) return NextResponse.json({ assignment: null, exercises: [], library, recent, previous });
  const ids = a.split.flatMap((d: any) => d.items.map((i: any) => i.exercise_id));
  const ex = ids.length ? (await q(`SELECT id, name, muscle_group, equipment, instructions, media_url FROM exercises WHERE id = ANY($1::uuid[])`, [ids])).rows : [];
  return NextResponse.json({ assignment: a, exercises: ex, library, recent, previous, sessions_this_week: Number(weekCount) });
}
