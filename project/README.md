# Afterglow — event booking

Afterglow is a dark, responsive event discovery and ticket reservation app built with Next.js, TypeScript, PostgreSQL, and Prisma. Seat availability is guarded by PostgreSQL row locks and check constraints. Paid checkout displays the supplied PhonePe QR and holds the seats for organizer review after the attendee submits a UPI transaction reference.

## Included

- Premium responsive event discovery UI, event details, signup/login, account dashboard, and booking history.
- Password hashing with bcrypt, signed seven-day HTTP-only sessions, role-checked event creation API.
- Two-minute checkout holds, extended to 24 hours after payment details are submitted, with lazy expiry, inventory constraints, and transactional confirmation.
- PhonePe QR payment submission, unique UPI reference tracking, organizer/admin approval and rejection, and transactional booking confirmation only after approval.
- Prisma schema and initial migration, sample event seed, Docker Compose PostgreSQL service, and a production build configuration.

## Requirements

- Node.js 20.9+ (Node 24 recommended) and npm.
- Docker Desktop with its Linux engine running, or a PostgreSQL 14+ database.
- No payment gateway keys are required. Organizers manually verify QR payments against their UPI account before approval.

## Local setup

```powershell
npm install
Copy-Item .env.example .env
docker compose up -d postgres
npm run db:generate
npm run db:deploy
$env:SEED_ORGANIZER_PASSWORD = "choose-a-long-local-password"
npm run db:seed
npm run dev
```

Open http://localhost:3000. `.env` is ignored by Git. Set a random `AUTH_SECRET` with at least 32 characters. Paid checkout displays `public/phonepe-payment-qr.png`. Replace that image with the payment QR you control. Attendees submit the UPI reference; an event organizer or admin must verify receipt in the payment app and approve the request. QR payments are not automatically verified.

## Database

The initial migration is in `prisma/migrations/20261204000000_init`; manual QR payment fields are added by the following migration. Development migration command: `npm run db:migrate`. Production migration command: `npm run db:deploy`. Seed data creates three upcoming events and an organizer account. Set `SEED_ORGANIZER_EMAIL` and `SEED_ORGANIZER_PASSWORD` before running the seed; the password is required only when creating the initial account. Keep those credentials private and change them before any shared environment.

Each event has one inventory row. All hold, expiry, payment confirmation, and cancellation paths lock that row first. The database checks that inventory counters stay nonnegative and within capacity. Reservation expiry runs lazily before a hold is created and can also run from `npm run db:expire-holds` every minute via a host scheduler. A missed scheduler run does not let expired holds remain eligible for confirmation.

## Verification commands

```powershell
npm run typecheck
npm run lint
npm run test
npm run build
```

The three inventory arithmetic unit tests run without external services. To exercise the required 100-way race against the actual PostgreSQL instance, start `npm run dev` in one terminal, configure `TEST_BASE_URL` if needed, and run `npm run test:concurrency` in another. That script creates a temporary capacity-10 event and user, sends 100 simultaneous authenticated requests, checks the database counters, then removes its test data. It uses PostgreSQL and the real HTTP API, never an in-memory inventory mock. Manual payment approval should be reviewed against the actual payment account before confirming a booking. Run `npm run db:expire-holds` from a scheduler at one-minute intervals in production. Ensure the database URL uses SSL in managed production services.

## Deploying

1. Provision managed PostgreSQL (Neon, Supabase, or equivalent) and set a TLS database URL.
2. Deploy this Next.js project to Vercel. Set `DATABASE_URL`, a fresh `AUTH_SECRET`, the correct PhonePe QR image in `public/phonepe-payment-qr.png` in the deployed project assets (it is not an environment variable).
3. Run `npm run db:deploy` as a release step before routing production traffic.
4. Configure `CRON_SECRET` and call `GET /api/cron/expire-holds` once per minute with `Authorization: Bearer $CRON_SECRET` from a managed scheduler. Alternatively run `npm run db:expire-holds` from a worker.
6. Ensure an organizer/admin reviews submitted references promptly; pending holds expire after 24 hours and expired payments require manual follow-up.

No deployment is performed by this project setup.

## Current scope notes

The organizer studio supports event creation, title edits, guarded deletion, inventory, confirmed booking counts, and revenue totals. The admin dashboard shows platform metrics and recent users, events, and payments, and can change user roles. Public signup deliberately creates ordinary users only; promote an organizer/admin through the protected admin route or directly in the database during initial setup. Poster images are supplied as URLs; there is no image storage/upload provider. Paid cancellations and automated refunds are not implemented. A manual payment request whose hold expires is kept in REVIEW; no booking is created, and the payment needs manual follow-up. QR payments are manual: only an organizer/admin who has checked the actual payment account should approve a reference.
