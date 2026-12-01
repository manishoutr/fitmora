import Link from 'next/link'; import { Logo } from '../../lib/ui';
export default function Features() {
  const groups = [
    ['Gym portal', [['Dashboard','Live KPIs: active members, expiries, dues, revenue, attendance.'],['Members','CRM with timeline, search, bulk import/export.'],['Memberships','Plans, renewals, freeze, extensions, full history.'],['Billing','Sequential invoices, discounts, GST fields, credit notes, PDFs.'],['Payments','Cash, UPI, card, bank transfer and online gateway with webhook verification.'],['Attendance','QR scanner, manual check-in with audit, branch rules.'],['Trainers','Staff roles, workout and diet plan assignment.'],['Classes','Schedules, capacity, bookings, waitlists, no-show rules.'],['Reports','Revenue, dues, retention, attendance trends; CSV/XLSX/PDF exports.']]],
    ['Member app', [['Home','Membership status, expiry, dues, announcements.'],['Digital card','Secure QR membership credential.'],['Payments','Invoices, receipts, online renewal.'],['Fitness','Assigned workouts, session logging, diet plans, progress.'],['Classes','Browse and book sessions.'],['Account','Profile, consents, notification preferences, data export.']]],
    ['Platform', [['White-label','Logo, colours, domains and feature entitlements per gym.'],['Super Admin','Tenant onboarding, SaaS billing, support, analytics.'],['Security','Role-based access, tenant isolation, audit logs.'],['APIs','Documented REST API, ready for native mobile apps.']]],
  ] as const;
  return (
    <div className="wrap">
      <nav className="topnav"><Link href="/"><Logo /></Link>
        <div className="navlinks"><Link href="/pricing">Pricing</Link><Link href="/demo">Book a demo</Link><Link href="/login" className="btn sm">Sign in</Link></div></nav>
      {groups.map(([g, items]) => (
        <section className="section" key={g}><h2>{g}</h2>
          <div className="grid c3">{items.map(([h, p]) => <div className="card" key={h}><h3>{h}</h3><p>{p}</p></div>)}</div>
        </section>
      ))}
    </div>
  );
}
