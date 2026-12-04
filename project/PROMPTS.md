# Development notes

## Main request

The project was developed from the user-provided “Ultimate Codex Prompt — Professional Event Booking System.” Its priorities were safe limited-capacity reservations, secure ownership, server-calculated payments, responsive event discovery, and clear setup/deployment documentation.

## Workflow

1. Inspect the existing workspace and preserve its generated `work/` and `outputs/` directories.
2. Scaffold one Next.js App Router application with TypeScript and Tailwind CSS.
3. Design a PostgreSQL/Prisma schema around users, events, a single inventory row per event, expiring holds, bookings, payments, idempotency records, and payment reference tracking.
4. Implement server-side session handling and validate API request bodies.
5. Serialize inventory mutations by locking the event inventory row in PostgreSQL transactions. Expiry, hold creation, payment confirmation, and cancellation all take that lock before changing counters.
6. Add a polished responsive event discovery UI and local/deployment instructions.
7. Validate schema, typecheck, lint, build, then exercise integration paths when local PostgreSQL and organizer approval is available.

## Design decisions

- PostgreSQL is the authoritative inventory store; no in-memory counter or cache controls ticket allocation.
- Inventory is stored as `capacity`, `reserved`, and `sold`; SQL CHECK constraints prevent negative or oversold totals.
- A 120-second hold reserves seats and is released once by a status transition from ACTIVE to EXPIRED.
- Confirmation keys persist the original JSON response, so retries can return the prior result.
- Paid holds cannot be confirmed through the free-booking endpoint. The PhonePe QR is static; attendees submit a UPI transaction reference and an organizer/admin manually verifies the receipt before approving. Server-side approval creates the booking and moves inventory from reserved to sold.
- An expired manual payment request must not claim released inventory. It moves to REVIEW for manual follow-up.
- Public registration only creates USER accounts; role elevation is an explicit database/admin operation.

## AI tools

OpenAI Codex in the VS Code workspace was used to scaffold and implement the application. No other AI tools were used.

## Known follow-up work

The organizer and admin dashboards now cover event creation/basic editing/guarded deletion, sales metrics, platform metrics, and role updates. Remaining work includes poster upload storage, paid cancellation/refunds, richer organizer booking details, full admin event/payment controls, and end-to-end verification with real payment approvals and production cron delivery before representing the platform as complete.
