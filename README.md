# TableFlow SaaS V4 — foundation preview

Cloudflare Workers + Neon PostgreSQL. Separate repository; no changes to V3.14. Implemented: self-service restaurant registration, 15-day trial, owner/staff login, role checks, tenant-scoped menu with PostgreSQL RLS, staff provisioning, platform restaurant listing and manual suspension/activation API, basic web workspace. This is not production-ready.

## Setup
1. Create a NEW Neon project (do not use the V3 database). Execute db/001_schema.sql once using the migration owner. Create a separate runtime login role without ownership, superuser or BYPASSRLS and apply the documented grants. Confirm RLS using that role.
2. npm install; set DATABASE_URL in .dev.vars for local HTTPS testing, or use Cloudflare Worker secret DATABASE_URL. Never commit secrets. npm test and npm run check.
3. Cloudflare dashboard > Workers & Pages > Create > import this GitHub repo; deploy command npx wrangler deploy. No paid service required by the configuration. Set DATABASE_URL secret before enabling registration. The deployment is not performed by committing this code.
4. Provision SUPER_ADMIN offline with a UUID, unique email and password hash produced by src/security.js hashPassword; restaurant_id NULL. No public super-admin signup. No default password.

## Security limits / next work
PBKDF2 uses 100,000 iterations due to Workers compatibility limits; benchmark against free CPU quota and adopt stronger managed authentication before public launch. Secure HttpOnly same-site cookies, hashed random session tokens, same-origin mutation guard, bounded JSON, parameterized queries, basic IP-based rate limit, role checks, RLS on menu only, audit on selected writes. No security guarantee. Rate-limit rows and expired sessions require scheduled cleanup. Email ownership verification, password reset, MFA, staff revocation, tenant RLS coverage across all future tables, subscription billing, idempotent orders and payments, backups, penetration testing and integration tests still required. Public registration is for development only. Free-tier CPU and Neon compute limits must be measured before deployment. No payment collection in this version.
