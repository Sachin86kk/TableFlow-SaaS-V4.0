BEGIN;
CREATE SCHEMA IF NOT EXISTS tf;
CREATE TABLE tf.restaurants (
 id uuid PRIMARY KEY, slug text UNIQUE NOT NULL CHECK(slug ~ '^[a-z0-9][a-z0-9-]{2,39}$'), name text NOT NULL CHECK(length(name) BETWEEN 1 AND 100),
 state text NOT NULL DEFAULT 'TRIAL' CHECK(state IN ('TRIAL','ACTIVE','SUSPENDED')), trial_until timestamptz NOT NULL DEFAULT now()+interval '15 days',
 plan text NOT NULL DEFAULT 'STARTER' CHECK(plan IN ('STARTER','PRO','BUSINESS')), created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE tf.accounts (
 id uuid PRIMARY KEY, restaurant_id uuid REFERENCES tf.restaurants(id), email text NOT NULL UNIQUE CHECK(email=lower(email)),
 password_hash text NOT NULL, role text NOT NULL CHECK(role IN ('OWNER','ADMIN','KITCHEN','WAITER','POS','SUPER_ADMIN')),
 active boolean NOT NULL DEFAULT true, created_at timestamptz NOT NULL DEFAULT now(),
 CHECK((role='SUPER_ADMIN')=(restaurant_id IS NULL)), UNIQUE(restaurant_id,id)
);
CREATE TABLE tf.sessions(token_hash text PRIMARY KEY, account_id uuid NOT NULL REFERENCES tf.accounts(id) ON DELETE CASCADE, expires_at timestamptz NOT NULL, created_at timestamptz NOT NULL DEFAULT now());
CREATE INDEX sessions_expiry ON tf.sessions(expires_at);
CREATE TABLE tf.rate_limits(bucket text PRIMARY KEY, hits integer NOT NULL, expires_at timestamptz NOT NULL);
CREATE INDEX rate_expiry ON tf.rate_limits(expires_at);
CREATE TABLE tf.menu (restaurant_id uuid NOT NULL REFERENCES tf.restaurants(id), id uuid NOT NULL, name text NOT NULL CHECK(length(name) BETWEEN 1 AND 100), price_paise integer NOT NULL CHECK(price_paise BETWEEN 0 AND 10000000), available boolean NOT NULL DEFAULT true, PRIMARY KEY(restaurant_id,id));
CREATE TABLE tf.audit(id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, restaurant_id uuid REFERENCES tf.restaurants(id), actor_id uuid REFERENCES tf.accounts(id), event text NOT NULL, created_at timestamptz NOT NULL DEFAULT now());
CREATE INDEX audit_tenant ON tf.audit(restaurant_id,created_at DESC);
ALTER TABLE tf.menu ENABLE ROW LEVEL SECURITY;
ALTER TABLE tf.menu FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_menu ON tf.menu USING(restaurant_id = nullif(current_setting('tf.tenant',true),'')::uuid) WITH CHECK(restaurant_id = nullif(current_setting('tf.tenant',true),'')::uuid);
COMMIT;
-- Create a separate login role tf_runtime using Neon console. Do not use an owner or BYPASSRLS role in the Worker.
-- Run these grants as migration owner after creating the role:
-- GRANT USAGE ON SCHEMA tf TO tf_runtime;
-- GRANT SELECT,INSERT,UPDATE ON tf.restaurants,tf.accounts,tf.rate_limits TO tf_runtime;
-- GRANT SELECT,INSERT,DELETE ON tf.sessions TO tf_runtime;
-- GRANT SELECT,INSERT,UPDATE,DELETE ON tf.menu TO tf_runtime;
-- GRANT INSERT ON tf.audit TO tf_runtime;
-- GRANT USAGE ON ALL SEQUENCES IN SCHEMA tf TO tf_runtime;
