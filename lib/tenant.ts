import { q } from './db';
export async function tenantBySlug(slug) {
  const r = await q(`SELECT t.*, b.display_name, b.primary_color, b.accent_color, b.logo_url, b.splash_text
    FROM tenants t LEFT JOIN tenant_branding b ON b.tenant_id=t.id WHERE t.slug=$1`, [slug]);
  return r.rows[0] || null;
}
export async function tenantById(id) {
  const r = await q(`SELECT t.*, b.display_name, b.primary_color, b.accent_color, b.logo_url, b.splash_text
    FROM tenants t LEFT JOIN tenant_branding b ON b.tenant_id=t.id WHERE t.id=$1`, [id]);
  return r.rows[0] || null;
}
export function brandVars(t) {
  return { '--brand': t?.primary_color || '#6C5CE7', '--accent': t?.accent_color || '#00D1B2' };
}
export const fmtINR = (n) => 'Rs\u00A0' + Number(n || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 });
export const fmtDate = (d) => d ? new Date(d).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }).replace(/ /g, '\u00A0') : '-';
