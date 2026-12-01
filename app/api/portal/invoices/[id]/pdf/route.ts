import { currentUser } from '../../../../../../lib/auth';
import { loadInvoice } from '../../../../../../lib/invoice-data';
import PDFDocument from 'pdfkit';
export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

const inr = (n: any) => 'Rs ' + Number(n).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const dt = (d: any) => new Date(d).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });

export async function GET(_req: Request, { params }: any) {
  const u = await currentUser();
  if (!u?.tenant_id) return new Response('Unauthorized', { status: 401 });
  const { id } = await params;
  const d = await loadInvoice(u.tenant_id, id);
  if (!d) return new Response('Not found', { status: 404 });
  const { inv, lines, pays, tenant } = d;
  const doc = new PDFDocument({ size: 'A4', margin: 48 });
  const chunks: Buffer[] = [];
  doc.on('data', (c: Buffer) => chunks.push(c));
  const done = new Promise<void>((r) => doc.on('end', () => r()));
  const brand = /^#[0-9a-fA-F]{6}$/.test(tenant.color) ? tenant.color : '#007AFF';
  const L = 48, R = 547;
  doc.fillColor(brand).font('Helvetica-Bold').fontSize(18).text(tenant.name, L, 48);
  doc.fillColor('#6B6B70').font('Helvetica').fontSize(9.5).text([tenant.address, tenant.gstin && 'GSTIN ' + tenant.gstin, tenant.phone].filter(Boolean).join('\n'), L, 72, { width: 260 });
  doc.fillColor('#1C1C1E').font('Helvetica').fontSize(26).text('INVOICE', 300, 48, { width: R - 300, align: 'right' });
  doc.fontSize(10).fillColor('#6B6B70').text('# ' + inv.invoice_number, 300, 82, { width: R - 300, align: 'right' });
  const label = inv.status === 'paid' ? 'PAID' : inv.status === 'void' ? 'VOID' : inv.status === 'draft' ? 'DRAFT' : inv.overdue ? 'OVERDUE' : '';
  if (label) doc.font('Helvetica-Bold').fontSize(11).fillColor(label === 'PAID' ? '#1E9E44' : label === 'OVERDUE' ? '#E52D22' : '#6B6B70').text(label, 300, 98, { width: R - 300, align: 'right' });
  doc.moveTo(L, 135).lineTo(R, 135).strokeColor('#E5E5EA').stroke();
  doc.font('Helvetica').fontSize(9).fillColor('#6B6B70').text('BILL TO', L, 150);
  doc.font('Helvetica-Bold').fontSize(12).fillColor('#1C1C1E').text(inv.full_name, L, 164);
  doc.font('Helvetica').fontSize(10).fillColor('#6B6B70').text([inv.member_number, inv.phone, inv.email].filter(Boolean).join('  |  '), L, 181);
  doc.fillColor('#1C1C1E').fontSize(10).text('Invoice date: ' + dt(inv.issued_on), 300, 152, { width: R - 300, align: 'right' });
  doc.text('Due date: ' + dt(inv.due_on), 300, 168, { width: R - 300, align: 'right' });
  let y = 215;
  doc.rect(L, y, R - L, 24).fill('#3C3C43');
  doc.fillColor('#fff').font('Helvetica-Bold').fontSize(9.5);
  doc.text('ITEM', L + 10, y + 8); doc.text('QTY', 300, y + 8, { width: 40, align: 'right' }); doc.text('RATE', 345, y + 8, { width: 70, align: 'right' }); doc.text('GST', 420, y + 8, { width: 40, align: 'right' }); doc.text('AMOUNT', 465, y + 8, { width: R - 475, align: 'right' });
  y += 24;
  doc.font('Helvetica').fontSize(10).fillColor('#1C1C1E');
  for (const l of lines) {
    doc.text(l.description, L + 10, y + 9, { width: 235 });
    doc.text(String(Number(l.qty)), 300, y + 9, { width: 40, align: 'right' });
    doc.text(inr(l.unit_price), 345, y + 9, { width: 70, align: 'right' });
    doc.text(Number(l.tax_pct) + '%', 420, y + 9, { width: 40, align: 'right' });
    doc.text(inr(l.amount), 465, y + 9, { width: R - 475, align: 'right' });
    y += 30; doc.moveTo(L, y).lineTo(R, y).strokeColor('#EDEDF0').stroke();
  }
  y += 14;
  const row = (l: string, v: string, bold = false, color = '#1C1C1E') => {
    doc.font(bold ? 'Helvetica-Bold' : 'Helvetica').fontSize(bold ? 11 : 10).fillColor(color);
    doc.text(l, 330, y, { width: 100 }); doc.text(v, 430, y, { width: R - 430, align: 'right' }); y += bold ? 22 : 17;
  };
  row('Sub total', inr(inv.subtotal));
  if (Number(inv.discount) > 0) row('Discount', '- ' + inr(inv.discount));
  row('GST', inr(inv.tax));
  doc.rect(325, y - 4, R - 325, 26).fill('#F2F2F7'); y += 2;
  row('Total', inr(inv.total), true);
  if (Number(inv.amount_paid) > 0) row('Payment made', '(-) ' + inr(inv.amount_paid), false, '#1E9E44');
  row('Balance due', inr(Number(inv.total) - Number(inv.amount_paid)), true, brand);
  if (pays.length) {
    y += 8; doc.font('Helvetica-Bold').fontSize(9).fillColor('#6B6B70').text('PAYMENTS RECEIVED', L, y); y += 14;
    doc.font('Helvetica').fontSize(9.5).fillColor('#1C1C1E');
    for (const p of pays) { doc.text(`${dt(p.created_at)}   ${String(p.method).replace('_', ' ')}   ${inr(p.amount)}`, L, y); y += 14; }
  }
  if (inv.notes) { y += 12; doc.font('Helvetica-Bold').fontSize(9).fillColor('#6B6B70').text('NOTES', L, y); doc.font('Helvetica').fontSize(10).fillColor('#1C1C1E').text(inv.notes, L, y + 14, { width: 300 }); }
  doc.font('Helvetica').fontSize(8.5).fillColor('#9A9AA0').text('This is a computer generated invoice.', L, 780, { width: R - L, align: 'center' });
  doc.end(); await done;
  return new Response(Buffer.concat(chunks), { headers: { 'Content-Type': 'application/pdf', 'Content-Disposition': `inline; filename="${inv.invoice_number}.pdf"` } });
}
