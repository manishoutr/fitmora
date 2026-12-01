import Link from 'next/link';
import { Logo } from '../lib/ui';
export default function Home() {
  return (
    <div className="wrap">
      <nav className="topnav">
        <Link href="/"><Logo /></Link>
        <div className="navlinks">
          <Link href="/features">Features</Link><Link href="/pricing">Pricing</Link>
          <Link href="/demo">Book a demo</Link><Link href="/faq">FAQ</Link><Link href="/legal">Legal</Link>
          <Link href="/login" className="btn sm">Sign in</Link>
        </div>
      </nav>
      <section className="hero">
        <h1>Your gym. Your brand.<br /><span>Our platform.</span></h1>
        <p>FITMORA is a white-label gym management platform. Members, memberships, billing, QR attendance, trainers and reports - under your gym's own brand, without building software.</p>
        <div className="row" style={{ justifyContent: 'center' }}>
          <Link href="/demo" className="btn">Book a demo</Link>
          <Link href="/pricing" className="btn sec">See pricing</Link>
        </div>
      </section>
      <section className="section">
        <div className="grid c3">
          {[
            ['Member CRM', 'Profiles, timelines, documents, bulk import and export with full audit trail.'],
            ['Billing and dues', 'GST-ready invoices, partial payments, credit notes and reconciliation.'],
            ['QR attendance', 'Secure member QR codes, instant eligibility checks and entry logs.'],
            ['Branded member app', 'Your logo, your colours. Membership card, renewals, workouts and classes.'],
            ['Trainers and plans', 'Workout templates, diet plans and progress tracking per member.'],
            ['Reports', 'Revenue, dues, retention, peak hours. Every number traceable to records.'],
          ].map(([h, p]) => <div key={h} className="card"><h3>{h}</h3><p>{p}</p></div>)}
        </div>
      </section>
      <section className="section">
        <h2>One platform, three products</h2>
        <p className="sub">Everything runs on one secure backend with strict data isolation between gyms.</p>
        <div className="grid c3">
          <div className="card"><h3>Gym portal</h3><p>The operations system for owners, managers, reception, accounts and trainers.</p></div>
          <div className="card"><h3>Member app</h3><p>Mobile-first app your members install, branded as your gym.</p></div>
          <div className="card"><h3>Super Admin</h3><p>We onboard, configure and support your gym centrally.</p></div>
        </div>
      </section>
      <section className="section" style={{ textAlign: 'center' }}>
        <h2>Ready to see it with your gym's branding?</h2>
        <p className="sub">We set up a configured demo with your logo and colours.</p>
        <Link href="/demo" className="btn">Book a demo</Link>
      </section>
      <footer>
        <div className="row" style={{ justifyContent: 'space-between' }}>
          <span><Logo /> - White-label gym management SaaS, built for independent gyms in India.</span>
          <span><Link href="/faq">FAQ</Link> - <Link href="/legal">Privacy and terms</Link></span>
        </div>
      </footer>
    </div>
  );
}
