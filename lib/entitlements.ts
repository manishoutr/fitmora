import { q } from './db';
import FEATURES from './features.json';

export type FeatureDef = { key: string; label: string; tier: string; status: string; note: string; category: string };
export const FEATURE_CATALOG = FEATURES as FeatureDef[];
export const CATEGORIES = ['Members', 'Billing', 'Attendance', 'Reports', 'Member app', 'Operations'];
const TIER_LABEL: Record<string, string> = { starter: 'Starter', growth: 'Growth', pro: 'Pro' };

export async function planFor(tenantId: string) {
  const r = await q(`SELECT sp.code, sp.name, sp.member_limit, sp.staff_limit, sp.location_limit, sp.features, ts.billing_cycle
    FROM tenant_subscriptions ts JOIN saas_plans sp ON sp.id=ts.saas_plan_id
    WHERE ts.tenant_id=$1 AND ts.status='active' ORDER BY ts.ends_on DESC LIMIT 1`, [tenantId]);
  return r.rows[0] || null;
}
export async function hasFeature(tenantId: string, key: string) {
  const p = await planFor(tenantId);
  return !!(p && p.features && p.features[key]);
}
// lowest plan tier that lists a feature, for "Upgrade to X" messages
export function tierFor(key: string) {
  const f = FEATURE_CATALOG.find(x => x.key === key);
  return f ? TIER_LABEL[f.tier] : 'a higher plan';
}
export async function memberLimitStatus(tenantId: string) {
  const p = await planFor(tenantId);
  const used = (await q(`SELECT count(*)::int AS c FROM members WHERE tenant_id=$1 AND status <> 'archived'`, [tenantId])).rows[0].c;
  const limit: number | null = p?.member_limit ?? null;
  return { used, limit, plan: p?.name || 'No plan', reached: limit !== null && used >= limit };
}
// Staff and branch counts for limit checks. Staff and branch creation screens are not built yet,
// so these are used for display on Super Admin and ready for those screens to enforce.
export async function usageFor(tenantId: string) {
  const [m, s, b] = await Promise.all([
    q(`SELECT count(*)::int AS c FROM members WHERE tenant_id=$1`, [tenantId]),
    q(`SELECT count(*)::int AS c FROM users WHERE tenant_id=$1 AND role <> 'member' AND status='active'`, [tenantId]),
    q(`SELECT count(*)::int AS c FROM branches WHERE tenant_id=$1`, [tenantId]),
  ]);
  return { members: m.rows[0].c, staff: s.rows[0].c, locations: b.rows[0].c };
}
