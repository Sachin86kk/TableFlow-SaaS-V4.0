# TableFlow SaaS V4 — foundation preview

Cloudflare Workers + Neon PostgreSQL. Separate repository; no changes to V3.14. Implemented: platform-managed restaurant registration, 15-day trial, owner/staff login, role checks, tenant-scoped menu with PostgreSQL RLS, staff provisioning, platform restaurant listing and manual suspension/activation API, basic web workspace. This is not production-ready.

## Setup
1. Create a NEW Neon project (do not use the V3 database). Create the tf_runtime role and run db/001 through db/006 in order as migration owner. Apply only missing migrations on existing databases. Create a separate runtime login role without ownership, superuser or BYPASSRLS and apply the documented grants. Confirm RLS using that role.
2. npm install; set DATABASE_URL in .dev.vars for local HTTPS testing, or use Cloudflare Worker secret DATABASE_URL. Never commit secrets. npm test and npm run check.
3. Cloudflare dashboard > Workers & Pages > Create > import this GitHub repo; deploy command npm run deploy. No paid service required by the configuration. Set DATABASE_URL secret before enabling access. The deployment is not performed by committing this code.
4. Configure Worker secrets DATABASE_URL (tf_runtime), MFA_KEY (stable, 64 random hex characters), RESEND_API_KEY and EMAIL_FROM (verified sender). Keep real values out of Git.

## First Super Admin

As migration owner, invite the operator privately in Neon after migration 006. Replace the example address before running.

```sql
INSERT INTO tf.platform_invite(email) VALUES ('operator@example.org');
```

Open /super-admin → Set up first Super Admin. Use the invited inbox within 24 hours. A setup code expires after 15 minutes or when replaced. Wait one minute between sends. Choose a unique password of 12–128 characters. Sign in with the authenticator field empty, enroll an authenticator under Security, then sign in with the next six-digit code. Platform MFA stays mandatory even in preview.

To renew only an expired, unused invitation for the same inbox, run as migration owner:

```sql
UPDATE tf.platform_invite SET valid_until=now()+interval '24 hours', code_hash=NULL, sent_at=NULL
WHERE claimed_at IS NULL AND valid_until<=now()
AND NOT EXISTS (SELECT 1 FROM tf.accounts WHERE role='SUPER_ADMIN');
```

## Security limits / next work
PBKDF2 uses 100,000 iterations due to Workers compatibility limits; benchmark against free CPU quota and adopt stronger managed authentication before public launch. Secure HttpOnly same-site cookies, hashed random session tokens, same-origin mutation guard, bounded JSON, parameterized queries, basic IP-based rate limit, role checks, RLS on menu only, audit on selected writes. No security guarantee. Rate-limit rows and expired sessions require scheduled cleanup. Email ownership verification, password reset, MFA, staff revocation, tenant RLS coverage across all future tables, subscription billing, idempotent orders and payments, backups, penetration testing and integration tests still required. Public registration is disabled. Free-tier CPU and Neon compute limits must be measured before deployment. No payment collection in this version.
