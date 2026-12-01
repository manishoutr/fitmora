import Link from 'next/link'; import { Logo } from '../../lib/ui';
export default function Legal() {
  return (
    <div className="wrap">
      <nav className="topnav"><Link href="/"><Logo /></Link><div className="navlinks"><Link href="/login" className="btn sm">Sign in</Link></div></nav>
      <section className="section" style={{ maxWidth: 720 }}>
        <h2>Privacy and terms</h2>
        <p className="sub">Draft templates for professional legal review before commercial use.</p>
        <div className="card"><h3>Privacy policy (draft)</h3>
          <p>We collect only the information needed to operate gym memberships, billing, attendance and fitness features. Body measurements and progress photos are treated as sensitive and are visible only to the member and authorised trainers. Members can request data export or deletion, subject to legal retention requirements for financial records.</p></div>
        <div className="card" style={{ marginTop: 16 }}><h3>Terms of service (draft)</h3>
          <p>FITMORA provides the platform; each gym is the controller of its member data and is responsible for its own pricing, refunds and member policies. Platform subscriptions are annual and refundable only as stated in the signed order form.</p></div>
        <div className="card" style={{ marginTop: 16 }}><h3>Refund and cancellation (draft)</h3>
          <p>Gym members: refunds follow each gym's own policy, shown on the invoice. Gyms: annual SaaS subscriptions can be cancelled at renewal; onboarding fees are non-refundable once configuration is delivered.</p></div>
      </section>
    </div>
  );
}
