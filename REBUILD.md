# Rebuilding FITMORA from scratch

The demo at https://fitmora.onrender.com runs on Render's free tier: web service `fitmora` (Node, Singapore) and Postgres `fitmora-db` (free plan). The free database **expires on 31 December 2026** and is deleted unless it is upgraded to a paid compute plan. Nothing in it is unique (it held only the seeded demo data), so this file is the way back.

## What Render does on every deploy

- Build command: `npm install && npm run build`
- Start command: `node scripts/migrate.js && node scripts/seed.js && npm run start`
  That is migrations, then seed (a no-op once any user exists), then the Next.js server, whose `start` script runs migrations again.
- Auto-deploy: On commit, branch `main`, from `manishoutr/fitmora` through Render's own GitHub connection. No personal access token is involved.

A fresh database plus one deploy is enough: the service creates the schema and seeds the demo data itself.

## Bring it back

1. Render -> New -> Postgres (free is fine). Copy its **Internal** database URL if the web service is in the same region, otherwise the **External** URL.
2. Web service -> Environment: `DATABASE_URL` = that URL, `DATABASE_SSL` = `require`. Optional: `FITMORA_DEMO=1` (adds a demo-only panel on the attendance page), `SITE_URL`, `SESSION_COOKIE`.
3. Deploy (Manual Deploy -> Deploy latest commit, or push any commit). The start command migrates and seeds.
4. Open https://fitmora.onrender.com/login and sign in with one of the demo accounts below.

The same thing by hand against any Postgres:

```bash
export DATABASE_URL='postgres://user:pass@host:5432/dbname'
export DATABASE_SSL=require
npm install
npm run migrate   # applies migrations/*.sql in filename order, tracked in _migrations
npm run seed      # demo data; skips itself if any user already exists
npm start         # migrations, then the production server on $PORT
```

Run it locally instead:

```bash
npm install
npm run db:start  # embedded PostgreSQL on port 5433
npm run migrate
npm run seed
npm run dev       # http://localhost:3100
```

## Demo logins

Password for all of them: `demo1234`.

| Role | Email |
| --- | --- |
| Platform admin | owner@fitmora.local |
| Gym owner | owner@iron-paradise.in |
| Reception | desk@iron-paradise.in |
| Accountant | accounts@iron-paradise.in |
| Trainer | trainer@iron-paradise.in |
| Member | member1@iron-paradise.in (member2 through member8 follow the same pattern) |

The second demo gym uses the same pattern at `@flexfit-studio.in`.

`npm run seed` creates two gyms (Iron Paradise Gym, Bhubaneswar, Pro plan; FlexFit Studio, Cuttack, Starter trial), 25 users, 16 members with subscriptions, 16 invoices with payments, 96 QR check-ins, class types and sessions, exercises, workout templates and one lead. It truncates the tables it fills first, so run it only against a demo database.

## Backup and restore

- `node scripts/backup.mjs [out.json]` dumps every table to one JSON file (default `backups/gymsaas-<timestamp>.json`; `backups/` is gitignored). It connects without TLS, so against a hosted database add `ssl: { rejectUnauthorized: false }` to its Client options.
- `node scripts/restore.mjs <backup.json> <target-db-url>` loads a dump into a database that already has the schema (run `npm run migrate` first). It truncates the tables it finds and inserts with `ON CONFLICT DO NOTHING`.

## What breaks when the free database expires

- The database and its data are deleted. The web service keeps running, and pages that do not touch the database (landing, pricing, FAQ, legal, the login form) still render, but every login and every portal, member and admin page fails, because they all query the database.
- Free web services also spin down when idle, so the first request afterwards takes about 20 seconds.

## State when the free database expired (29 December 2026)

Only demo data: 2 seeded gyms, 25 demo users, 16 demo members, 20 invoices (16 seeded plus 4 created while testing the billing screen on 1 December), 1 cancelled class booking, 18 login records, 1 seeded lead. No real gym, member, lead or payment was ever in it. A JSON dump taken before expiry is kept privately, outside this repo.
