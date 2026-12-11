# FITMORA

A white-label gym management platform. Each gym gets its own staff portal and its own branded member app on shared multi-tenant infrastructure, so an independent gym can run memberships, billing, attendance and a member app without building any software.

Live demo: https://fitmora.onrender.com

![FITMORA landing page](docs/screenshots/1-landing.png)

## Who it is for

- Independent gyms, starting with single and two-branch gyms in Bhubaneswar
- Gym owners, managers, reception staff, accountants and trainers
- Members, who use an installable web app branded as their gym

## Screenshots

All screenshots are from the live demo deployment, which runs on seeded sample data.

**Owner dashboard**: collections, dues, expiring memberships and 30-day trends.

![Owner dashboard](docs/screenshots/2-portal-dashboard.png)

**Members**: subscriptions, expiry, dues, freeze and renew from one list.

![Members list](docs/screenshots/3-portal-members.png)

**Invoices and payments**: GST invoices with partial payments, credit notes and refunds.

![Invoices](docs/screenshots/4-portal-invoices.png)

**Attendance**: camera QR scanner, token fallback, manual check-in and a live entry feed.

![Attendance](docs/screenshots/5-portal-attendance.png)

**Reports**: profit and loss, collections by method, revenue by plan, GST, attendance and peak hours, all computed from records and exportable as CSV.

![Reports](docs/screenshots/6-portal-reports.png)

**Member app** (installed web app, phone width):

| Home | Membership card | Workouts |
| --- | --- | --- |
| ![Member home](docs/screenshots/7-member-home.png) | ![Membership card](docs/screenshots/8-member-card.png) | ![Workouts](docs/screenshots/9-member-workouts.png) |

## What is in it

**Gym portal (staff)**

- Dashboard with collections, outstanding dues, memberships expiring in the next 15 days, revenue and check-in trends
- Reception desk: search a member by name, number or phone and check them in, approve pending check-ins, see today's classes and memberships expiring this week
- Member records: profile, subscription history, dues, freeze and unfreeze, renewals, CSV import and export, audit trail
- Membership plans with duration, price, tax and joining fee
- Attendance: camera QR scanner, paste-token fallback, manual check-in with owner approval, denied entries, expiry warnings
- Device registry for biometric and access-control readers, with member mapping and a check-in webhook
- Classes and bookings: weekly calendar, rosters, reschedule and cancel
- Exercise library with a demo video per exercise
- Trainers and personal training: assignments, PT packages, session logs, commission per trainer
- Invoices and payments: GST invoices and PDFs, partial payments, credit notes, refunds, saved items library
- Items and stock: item catalogue, stock tracking, low-stock flags
- Point of sale: counter billing that creates a paid invoice and drops stock
- Reports: profit and loss, collections by method, revenue by plan, GST collected, attendance, peak hours, CSV exports
- Settings: staff accounts and roles, gym branding, branches

**Member app (installable PWA)**

- Membership card with a QR code for entry
- Today's workout, workout plan and set logging, including a live session screen
- Diet plan
- Class booking
- Progress tracking with a weight log and chart
- Notifications, profile and settings

**Platform admin (super admin)**

- Gyms, subscription plans, gym subscriptions and platform billing
- Leads from the website demo form, support tickets, audit log

## Stack

- Next.js 14 (App Router) and React 18 in TypeScript
- PostgreSQL through `pg` with plain SQL migrations, no ORM
- Session cookie auth with scrypt password hashing and role-based permissions (owner, manager, receptionist, accountant, trainer, member, super admin)
- PDF invoices with `pdfkit`, QR generation and scanning with `qrcode` and `jsqr`
- Installable PWA with a manifest and service worker
- Deployed on Render with a hosted Postgres database

## Run it locally

Requires Node 18 or newer.

```bash
npm install
npm run db:start   # starts embedded PostgreSQL on port 5433, downloads binaries on first run
npm run migrate    # applies migrations/*.sql
npm run seed       # creates two sample gyms with members, invoices, payments, classes
npm run dev        # http://localhost:3100
```

`npm start` runs the migrations and then the production server on `PORT` (default 3100).

Environment variables:

| Variable | Purpose |
| --- | --- |
| `DATABASE_URL` | Postgres connection string, defaults to `postgres://postgres:gymsaas@127.0.0.1:5433/gymsaas` |
| `DATABASE_SSL` | Set to `require` for a hosted Postgres that needs TLS |
| `PORT` | Server port, defaults to 3100 |
| `SESSION_COOKIE` | Cookie name for the session, defaults to `fitmora_session` |

Seeded demo logins, password `demo1234`:

| Role | Email |
| --- | --- |
| Platform admin | owner@fitmora.local |
| Gym owner | owner@iron-paradise.in |
| Member | member1@iron-paradise.in |

Tests: `node tests/acceptance.mjs` and `node tests/security.mjs` drive the running app on port 3100 with Playwright, which is not in `package.json` and has to be installed separately.

## Project layout

```
app/          routes: public site, /portal (staff), /member (member app), /admin (platform), /api
lib/          server helpers: auth, permissions, database, tenant, attendance, invoicing, audit
migrations/   numbered SQL migrations
scripts/      migrate, seed, local database start, backup and restore
tests/        acceptance and security scripts
```

## Status

This is an early build, working end to end on the demo deployment with sample data. It has not yet run with a paying gym.

- Payments are recorded manually (cash, UPI, card, bank) and allocated to invoices. No payment gateway is integrated.
- No WhatsApp or SMS provider is connected, so renewal and payment reminders are not sent. Notifications are in-app only.
- Gym branding covers name, colours and splash text. Logo and app icon upload are not built.
- Branches exist in the data model, but there is no branch switcher or branch-level reporting UI yet.
- The biometric device webhook, registry and member mapping are built but have not been tested against real hardware.
- The demo runs on Render's free tier, so the first request after it goes idle can take about 20 seconds.
- No license file yet.
