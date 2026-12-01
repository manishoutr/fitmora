import Link from 'next/link'; import { Logo } from '../../lib/ui';
export const metadata = { title: 'FAQ - FITMORA', description: 'Common questions about FITMORA gym management: biometric attendance, billing, member app, pricing and data.' };
const QA = [
  ['How do members check in?', 'Primarily with a fingerprint device at the door - one touch, under a second. QR code from the member app works as a backup, and the front desk can mark attendance manually.'],
  ['Do members need to install an app?', 'The member app is a web app that installs to the home screen on any phone - no app store needed. Members get gym branding, workouts, diet plans, class booking, payments and their attendance history.'],
  ['How does billing work?', 'Create GST invoices with your own numbering, record cash/UPI/card payments, issue credit notes for refunds, and see dues at a glance. Members see their invoices and pay online once you connect a payment gateway.'],
  ['Can I sell personal training?', 'Yes. Define PT packages (sessions, price, trainer commission), sell them from a member profile, and trainers log each session from their own login. Commissions are computed automatically.'],
  ['What do trainers see?', 'Trainers sign in with their own account and see only their assigned members, workout and diet tools, and the PT sessions they need to deliver. They never see billing or settings.'],
  ['Is my member data safe?', 'Each gym sees only its own data. Body measurements and photos are visible only to the member and authorised trainers. You can export or delete member data on request.'],
  ['What does it cost?', 'Starter Rs 999/month, Growth Rs 1,999/month, Pro Rs 3,999/month, before GST, with annual plans at roughly two months free. Every plan includes the member app, biometric attendance and billing.'],
  ['Can I cancel?', 'Annual subscriptions can be cancelled at renewal. Onboarding fees are non-refundable once your gym is configured.'],
];
export default function Faq() {
  return (
    <div className="wrap">
      <nav className="topnav"><Link href="/"><Logo /></Link><div className="navlinks"><Link href="/pricing">Pricing</Link><Link href="/demo">Book a demo</Link><Link href="/login" className="btn sm">Sign in</Link></div></nav>
      <section className="section" style={{ maxWidth: 760 }}>
        <h2>Frequently asked questions</h2>
        <p className="sub">Everything gym owners usually ask before switching.</p>
        {QA.map(([q, a]) => (
          <div className="card" key={q} style={{ marginTop: 14 }}>
            <h3 style={{ fontSize: 16 }}>{q}</h3>
            <p className="sm" style={{ marginTop: 6, color: 'var(--mut)' }}>{a}</p>
          </div>
        ))}
        <p className="mut sm" style={{ marginTop: 22 }}>Something else? <Link href="/demo" style={{ color: 'var(--brand)' }}>Book a demo</Link> and ask us directly.</p>
      </section>
    </div>
  );
}
