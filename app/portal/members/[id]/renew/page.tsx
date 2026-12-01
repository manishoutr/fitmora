import { q } from '../../../../../lib/db';
import { currentUser } from '../../../../../lib/auth';
import { renewAndPay } from '../../../actions';
import { SubmitBtn } from '../../../../../lib/submit';
import { PlanPayFields } from '../../new/fields';
import { fmtDate, fmtINR } from '../../../../../lib/tenant';
import Link from 'next/link';
import { redirect } from 'next/navigation';
export const dynamic = 'force-dynamic';
export default async function RenewMember({ params }: any) {
  const u = await currentUser(); if (!u?.tenant_id) redirect('/login');
  const { id } = await params;
  const m = (await q('SELECT * FROM members WHERE id=$1 AND tenant_id=$2', [id, u.tenant_id])).rows[0];
  if (!m) redirect('/portal/members');
  const plans = (await q('SELECT * FROM membership_plans WHERE tenant_id=$1 AND active ORDER BY price', [u.tenant_id])).rows;
  const last = (await q(`SELECT s.ends_on, s.plan_id, p.name AS plan_name FROM member_subscriptions s LEFT JOIN membership_plans p ON p.id=s.plan_id
    WHERE s.member_id=$1 AND s.tenant_id=$2 ORDER BY s.ends_on DESC LIMIT 1`, [id, u.tenant_id])).rows[0];
  const sorted = last?.plan_id ? [...plans].sort((a: any, b: any) => (a.id === last.plan_id ? -1 : b.id === last.plan_id ? 1 : 0)) : plans;
  return (
    <>
      <div className="pagehead">
        <div>
          <Link href={'/portal/members/' + id} className="sm" style={{ color: 'var(--brand)' }}>{m.full_name}</Link>
          <h1 style={{ marginTop: 4 }}>Renew membership</h1>
          <div className="mut sm">
            {last ? <>Current plan: <b>{last.plan_name}</b> · ends {fmtDate(last.ends_on)}. The renewal starts the day after.</> : 'No previous membership - pick a plan to start.'}
          </div>
        </div>
      </div>
      <div className="card" style={{ maxWidth: 560 }}>
        <form action={renewAndPay}>
          <input type="hidden" name="idem" value={crypto.randomUUID()} />
          <input type="hidden" name="member_id" value={id} />
          <PlanPayFields plans={JSON.parse(JSON.stringify(sorted))} />
          <SubmitBtn className="btn" style={{ marginTop: 18, width: '100%' }} busy="Renewing…">Renew and record payment</SubmitBtn>
        </form>
      </div>
    </>
  );
}
