import { NextResponse } from 'next/server';
import { q } from '../../../../../lib/db';
import { apiMember } from '../../../../../lib/memberApi';
export async function GET() {
  const ctx = await apiMember(); if ('error' in ctx) return ctx.error;
  const inv = (await q(`SELECT id, invoice_number, status, subtotal, discount, tax, total, amount_paid, issued_on, due_on
    FROM invoices WHERE member_id=$1 ORDER BY issued_on DESC`, [ctx.member.id])).rows;
  const lines = inv.length ? (await q(`SELECT invoice_id, description, qty, unit_price, tax_pct, amount FROM invoice_lines WHERE invoice_id = ANY($1::uuid[])`, [inv.map((i: any) => i.id)])).rows : [];
  return NextResponse.json({ invoices: inv.map((i: any) => ({ ...i, lines: lines.filter((l: any) => l.invoice_id === i.id) })) });
}
