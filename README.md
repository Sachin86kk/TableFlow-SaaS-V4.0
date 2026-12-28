# TableFlow SaaS V4 — foundation preview

Cloudflare Workers + Neon PostgreSQL. Separate repository; no changes to V3.14. Implemented: platform-managed restaurant registration, 15-day trial, owner/staff login, role checks, tenant-scoped menu with PostgreSQL RLS, staff provisioning, platform restaurant listing and manual suspension/activation API, basic web workspace. This is not production-ready.

## Setup
1. Create a NEW Neon project (do not use the V3 database). Create the tf_runtime role and run db/001 through db/010 in order as migration owner. Apply only missing migrations on existing databases. Create a separate runtime login role without ownership, superuser or BYPASSRLS and apply the documented grants. Confirm RLS using that role.
2. npm install; set DATABASE_URL in .dev.vars for local HTTPS testing, or use Cloudflare Worker secret DATABASE_URL. Never commit secrets. npm test and npm run check.
3. Cloudflare dashboard > Workers & Pages > Create > import this GitHub repo; deploy command npm run deploy. No paid service required by the configuration. Set DATABASE_URL secret before enabling access. The deployment is not performed by committing this code.
4. Configure Worker secrets DATABASE_URL (tf_runtime), MFA_KEY (stable, 64 random hex characters). Restaurant login uses only Google Authenticator. Keep MFA_KEY stable. Keep real values out of Git.

## First Super Admin

As migration owner, invite the operator privately in Neon after migration 006. Replace the example address before running.

```sql
INSERT INTO tf.platform_invite(email) VALUES ('operator@example.org');
```

For an existing invitation skip the INSERT. Run [issue-platform-key.sql](scripts/issue-platform-key.sql) privately in the Neon SQL Editor as the database owner. Check the returned email. Keep the setup_key private. It expires after 15 minutes and issuing a replacement invalidates the previous key. No rows means there is no eligible invitation.

Open /super-admin → Set up first Super Admin. Enter the invited email and setup key. Scan the QR with Google Authenticator, choose a unique password of 12–128 characters and confirm with the current six-digit code. If you restart setup, scan the new QR. Use the next code for sign-in. Super Admin login requires email, password and a fresh authenticator code even in preview. Email delivery is unnecessary for platform access. Existing accounts without an authenticator cannot sign in under this policy. Preserve MFA_KEY across deployments.

## Restaurant access and recovery

Deploy with the 001–008 schema and stable MFA_KEY. Build the QR asset before deployment. Super Admin sign-in still requires email, password and authenticator. Restaurant sign-in uses one factor, a time-based code. Never share owner sessions or QR secrets with staff.

- New restaurant → Restaurants → Add restaurant. The owner scans the private QR and confirms a code within 10 minutes. Only then are the restaurant and account created.
- Existing accounts without an authenticator must enroll before their next login. Super Admin → Restaurants → Set up owner authenticator. The owner can then use Staff → Set up authenticator for existing staff.
- Owners can open any of their own three workspaces with one browser session. Use the admin workspace to manage dishes, prices, preparation times and visibility. Staff use their own link from Staff → Copy link and their own authenticator. A staff link identifies the account without granting access. Use separate browser profiles on shared devices.
- For a lost phone, verify the person's identity independently. Super Admin can replace an owner's key. Owners can replace staff keys. Enter a fresh code from your own authenticator. This immediately revokes the target's key and sessions. The account stays blocked until the replacement QR is verified. Restart recovery if the dialog closes or expires. Never send QR screenshots through public channels.
- Wait for a new six-digit code after confirmation or sign-in. Replayed codes are rejected. Restaurant login allows five attempts per account per minute plus an IP limit.

## Workspace UI and table access

The public restaurant route returns public website settings and branding. Use the table QR for customer ordering or the authenticated Menu panel for editing. No menu rows are removed. The same home layout applies to existing and new restaurants.

The first successful order takes the table lock in PostgreSQL. A second browser cannot view an occupied table's menu or submit a competing order. The ordering browser retains its session on refresh. A cancelled final order or a settled bill releases the table. Partial payments keep it locked. There is no timed release.

Run `node scripts/ui-assets.js` after upgrading Lucide or the font packages. The generated assets and licenses are served locally from public/ui. The dining room hero is an original illustrative image shared across tenants.

## Restaurant sites

Apply db/007_restaurant_website.sql before deploying 4.7. Run npm run build to include both the QR generator and camera scanner. Each active or in-trial restaurant has its own /r/{slug} page. The Website tab lets an owner or restaurant admin publish a welcome message, story, opening hours, address, public phone, palette and cover. Only enter details intended for visitors. Camera scanning runs locally after permission and accepts only table links from the current website and restaurant.

Team sign-in is at /r/{slug}/team. Admin includes POS & Billing. Kitchen and Waiter have dedicated workspaces. Old POS links redirect to the billing tab and legacy POS accounts keep their restricted role. The six-digit login submits when the required fields are complete. Setup and recovery still require explicit confirmation.

## Website orders and media (4.8)

Run migration 008 once on top of 007. Existing restaurants default to pickup with payment at collection. Admin → Website controls delivery availability and pausing orders. This is direct restaurant fulfillment. No online gateway, courier dispatch service, address verification or delivery fee is configured.

- Website → Upload logo or cover. Menu → New dish or existing dish → Upload photo. The browser resizes JPEG, PNG and WebP uploads up to 12 MB and submits a compressed image under 300 KB. Public photos are stored separately in Neon with tenant isolation. Replacing a photo changes its URL. Old public URLs may be cached for up to a day.
- The public home keeps its branding and links to /r/{slug}/order. GET /api/store/{slug} returns orderable dishes and pricing. POST /api/store/{slug}/orders accepts the cart, an expected total in paise, fulfillment details and a random 32-byte hex token. The server checks prices, tax and stock atomically. Retry with the same token for the same order. POST /api/store/{slug}/track uses that token. Keep it private. The last order token and cart are stored per restaurant in the browser, without customer contact details.
- Kitchen sees active tickets without addresses or phone numbers. Admin → Online orders can cancel before preparation, dispatch a delivery or confirm receipt of payment. The online queue includes active orders and recent orders from the past day. Daily reports include completed online collections. Online orders never allocate a dining table.
- The website and ordering tab use the uploaded logo. Staff workspaces have role icons. The domain favicon provides a fallback for raw API URLs.

### Table websites (4.9)

In Admin → Tables, use Open table website or Print QR. Existing printed links at `/r/{slug}?table={token}` open the branded dine-in website with the table already selected. The Website panel controls the shared branding. Pausing online pickup and delivery leaves dine-in available.

### Dine-in cart (4.10)

Apply db/009_table_cart.sql once before deploying. The first dish reserves the table for the guest cookie. Each cart quantity change renews the 10-minute hold. Removing the last dish releases it. Review the order in the same page, then confirm with Place order. Checkout atomically replaces the cart hold with the existing dining session lock, which has no cart timeout. Payment or cancellation of the last active order releases that session. Online pickup and delivery use a separate cart.

### Restaurant operations (4.11)

Apply db/010_service.sql once in a transaction after 009, before deploying the Worker. The V4 Neon project already has this migration. Use a dedicated tf_runtime connection. The Worker scopes tenant data explicitly even when an owner connection bypasses row policies.

- Admin → Tables & QR → Manage table allows editing the name, section and seats, replacing a QR, disabling and enabling, or deleting a table. Deletion archives it, removes it from capacity counts and retires the QR. History and invoice links are preserved. Active carts and dining sessions block changes.
- Inventory includes ingredients, suppliers on purchases, recipe quantities, low stock and seven-day average dine-in demand. Recipes use the selected ingredient unit. Setting a recipe line to zero removes it. Recipe consumption and tracked dish stock are both enforced. Cancellations restore the original quantities.
- Orders groups tickets by the main order day in India. Kitchen can start and finish dishes individually. Waiters can add menu items or enter an off-menu extra with pricing deferred until before billing.
- POS supports bill history, fixed or capped discounts, and explicit release. Override requires confirmation and a reason. It closes the table, retains the unpaid invoice, cancels pending-price extras and keeps active food in the pickup queue. Payment is recorded separately. The daily report can be printed to PDF in the browser.
- Guests can claim a point per ₹100 of paid net dining subtotal once per bill. Keep the generated loyalty code private.

This is a port of workflows from the java-v3 branch into the existing Worker. The V4 login, role model, cart lock, appearance and online ordering remain in place. No V3 database records or login credentials are imported.
