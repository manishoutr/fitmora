import { NextResponse } from 'next/server';
import { q } from '../../../../../lib/db';
import { hasFeature } from '../../../../../lib/entitlements';
import { apiMember } from '../../../../../lib/memberApi';

export async function GET() {
  const ctx = await apiMember(); if ('error' in ctx) return ctx.error;
  if (!(await hasFeature(ctx.member.tenant_id, 'workout_diet'))) return NextResponse.json({ locked: true, feature: 'workout_diet' });
  const plan = (await q(
    `SELECT dp.*, u.full_name AS trainer FROM diet_plans dp LEFT JOIN users u ON u.id=dp.trainer_id
     WHERE dp.member_id=$1 AND dp.active ORDER BY dp.created_at DESC LIMIT 1`, [ctx.member.id])).rows[0];
  return NextResponse.json({ plan: plan || null });
}
