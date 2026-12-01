import { q } from '../../../../lib/db';
import { currentUser } from '../../../../lib/auth';
import { joinAndPay } from '../../actions';
import { SubmitBtn } from '../../../../lib/submit';
import { PlanPayFields } from './fields';
import Link from 'next/link';
import { redirect } from 'next/navigation';
export const dynamic = 'force-dynamic';
export default async function NewMember() {
  const u = await currentUser(); if (!u?.tenant_id) redirect('/login');
  const plans = (await q('SELECT * FROM membership_plans WHERE tenant_id=$1 AND active ORDER BY price', [u.tenant_id])).rows;
  const Step = ({ n, t }: any) => <div className="row" style={{ gap: 10, margin: '22px 0 12px' }}>
    <span style={{ width: 26, height: 26, borderRadius: 13, background: 'var(--brand)', color: '#fff', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', fontWeight: 700, fontSize: 14 }}>{n}</span>
    <h3 style={{ margin: 0 }}>{t}</h3></div>;
  return (
    <>
      <div className="pagehead">
        <div>
          <Link href="/portal/members" className="sm" style={{ color: 'var(--brand)' }}>All members</Link>
          <h1 style={{ marginTop: 4 }}>New member</h1>
          <div className="mut sm">Details, membership and payment in one go - you will land on the receipt.</div>
        </div>
      </div>
      <div className="card" style={{ maxWidth: 560 }}>
        <form action={joinAndPay}>
          <input type="hidden" name="idem" value={crypto.randomUUID()} />
          <Step n="1" t="Member details" />
          <label>Full name</label><input name="full_name" required autoFocus />
          <label>Phone</label><input name="phone" />
          <label>Email</label><input name="email" type="email" />
          <PlanPayFields plans={JSON.parse(JSON.stringify(plans))} steps />
          <SubmitBtn className="btn" style={{ marginTop: 18, width: '100%' }} busy="Saving…">Add member{plans.length ? ' and record payment' : ''}</SubmitBtn>
        </form>
      </div>
    </>
  );
}
