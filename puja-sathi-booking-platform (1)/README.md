# Puja Sathi

A Next.js App Router and PostgreSQL/Drizzle application for public puja booking and private administration. Customers do not need accounts or make an online payment.

## Local setup

1. Install dependencies with `npm install` and copy `.env.example` to `.env` if you do not already have an environment file. Set `DATABASE_URL` to a PostgreSQL database.
2. On a **new empty database**, apply the checked-in migrations with `npx drizzle-kit migrate --config=drizzle.config.ts`. For disposable development databases, `npx drizzle-kit push --config=drizzle.config.ts` is an alternative; do not mix push and migration histories on the same database.
3. Set `ADMIN_EMAIL` and a unique `ADMIN_PASSWORD` of at least 12 characters, then run `npx tsx src/db/seed.ts`. This adds the initial catalogue, packages, slots, content and (if configured) a bcrypt-hashed administrator. Re-running the seed does not change an existing admin password.
4. Run `npm run dev` and visit `/`. The administrator-only portal is `/admin`. The local preview environment has a randomly generated admin password in its server-side `.env`; use those values to sign in and rotate them before deployment. Never commit `.env` or share the password.

The initially seeded priest profiles, reviews, event dates, descriptions and prices are illustrative starter content, not verified business records. **Replace or unpublish them in the admin portal before accepting real bookings.** No sample bookings are created.

## Email and recovery

Set `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM`, and `APP_URL` in the deployment environment. Use a verified sender and TLS-enabled SMTP provider. New bookings are committed before delivery is attempted. Two unique outbox records track the admin notification to `pujasathisupport@gmail.com` and the customer confirmation with PDF attachment. If SMTP is unavailable, bookings are retained and failed deliveries are visible in the admin portal.

Set a long random `CRON_SECRET` and schedule `GET /api/cron/notifications` with `Authorization: Bearer <CRON_SECRET>` every few minutes to retry pending/failed mail. Admins may also use **Email notifications → Retry failed**. Atomic claims and stable Message-IDs reduce duplicates; as with SMTP generally, exactly-once delivery cannot be guaranteed if a provider accepts a message immediately before a worker crashes. Monitor the outbox and provider delivery logs. Password recovery uses the same SMTP configuration and a one-time 30-minute token. If recovery is unavailable, use a protected database/operations procedure to provision a new admin with the seed environment variables.

## Security and operations

- Set `NEXT_PUBLIC_TURNSTILE_SITE_KEY` and `TURNSTILE_SECRET_KEY` to enable Cloudflare Turnstile; without them, the honeypot and database-backed rate limits still apply. Both keys must be configured together. Configure the site key at build time.
- Admin sessions use hashed opaque tokens, HTTP-only SameSite cookies, expiry and server-side role checks. HTTPS is required in production. Administrative mutations verify the request origin. Receipt lookup requires the booking reference plus registered phone number.
- Bookings, slot capacity and the preferred Brahmin are checked under a PostgreSQL transaction/advisory lock. Booking requests have an idempotency key. Avoid creating overlapping slots; the admin API validates time ranges in the form `9:00 AM – 11:00 AM`.
- Uploaded JPG, PNG and WebP images are validated and stored in PostgreSQL, so no ephemeral server filesystem or external image-storage credentials are required. Limit database and request sizes appropriately for your hosting provider.
- Schedule encrypted PostgreSQL backups (for example, daily `pg_dump` plus continuous managed-provider point-in-time recovery), retain them offsite, and regularly test restores. Backups include uploaded images. Restrict database access and configure monitoring, retention and access policies appropriate to your business.
- Run behind HTTPS and a trusted reverse proxy, configure provider-level rate limits/WAF, and review the business terms, privacy policy, prices, availability and service area before launch.

## Deployment

Provision managed PostgreSQL, configure the environment variables in your hosting provider, apply migrations, run the seed securely once, and deploy the Next.js application (for example to Vercel). Set `APP_URL` to the canonical HTTPS origin. Configure an external authenticated scheduler for notification retries, and test SMTP delivery to both the administrator and a customer address. The health endpoint is `/api/health`.

## Key flows

Public: explore `/pujas`, choose a package and optional Brahmin, pick a live available slot, submit the booking and download the receipt. `/booking` retrieves a receipt or requests cancellation using the booking reference and registered phone.

Admin: `/admin` manages bookings, priests, pujas, packages, events, time slots, date/priest blocks, customer history, testimonials, settings, and notification retries. Booking status and assignment changes are checked for conflicts. Images are uploaded directly from the editor.
