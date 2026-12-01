import { q } from './db';
export async function audit({ tenantId = null, actor = null, action, entity = null, entityId = null, before = null, after = null }) {
  await q('INSERT INTO audit_log(tenant_id,actor_id,actor_name,action,entity,entity_id,before,after) VALUES($1,$2,$3,$4,$5,$6,$7,$8)',
    [tenantId, actor?.id || null, actor?.full_name || 'system', action, entity, entityId ? String(entityId) : null,
     before ? JSON.stringify(before) : null, after ? JSON.stringify(after) : null]);
}
