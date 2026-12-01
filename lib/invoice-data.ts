import { q } from './db';
export async function loadInvoice(tenantId: string, id: string) {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const inv = (await q(`SELECT i.*, m.full_name, m.member_number, m.phone, m.email,
      (i.status IN ('open','partial') AND i.due_on < current_date) AS overdue
    FROM invoices i JOIN members m ON m.id=i.member_id WHERE i.id=$1 AND i.tenant_id=$2`, [id, tenantId])).rows[0];
  if (!inv) return null;
  const [lines, pays, t] = await Promise.all([
    q('SELECT * FROM invoice_lines WHERE invoice_id=$1 ORDER BY pos', [id]),
    q(`SELECT p.method, p.created_at, a.amount FROM payment_allocations a JOIN payments p ON p.id=a.payment_id WHERE a.invoice_id=$1 ORDER BY p.created_at`, [id]),
    q(`SELECT t.name, t.legal_name, t.gstin, t.address, t.phone, b.display_name, b.primary_color FROM tenants t LEFT JOIN tenant_branding b ON b.tenant_id=t.id WHERE t.id=$1`, [tenantId]),
  ]);
  const tn = t.rows[0];
  return { inv, lines: lines.rows, pays: pays.rows, tenant: { name: tn.display_name || tn.legal_name || tn.name, address: tn.address || '', gstin: tn.gstin || '', phone: tn.phone || '', color: tn.primary_color || '#007AFF' } };
}
