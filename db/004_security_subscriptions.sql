BEGIN;
ALTER TABLE tf.accounts ADD COLUMN email_verified_at timestamptz, ADD COLUMN mfa_cipher text, ADD COLUMN mfa_last_step bigint NOT NULL DEFAULT -1;
ALTER TABLE tf.restaurants ADD COLUMN paid_until timestamptz;
CREATE TABLE tf.email_challenges(account_id uuid PRIMARY KEY REFERENCES tf.accounts(id),token_hash text NOT NULL,expires_at timestamptz NOT NULL);
CREATE TABLE tf.mfa_pending(account_id uuid PRIMARY KEY REFERENCES tf.accounts(id),cipher text NOT NULL,expires_at timestamptz NOT NULL);
CREATE TABLE tf.subscription_orders(id uuid PRIMARY KEY,restaurant_id uuid NOT NULL REFERENCES tf.restaurants(id),plan text NOT NULL CHECK(plan IN ('STARTER','PRO','BUSINESS')),amount integer NOT NULL CHECK(amount>0),link_id text UNIQUE,link_url text,status text NOT NULL DEFAULT 'PENDING' CHECK(status IN ('PENDING','PAID','REVIEW')),payment_id text UNIQUE,created_at timestamptz NOT NULL DEFAULT now(),paid_at timestamptz);
CREATE INDEX subscriptions_tenant ON tf.subscription_orders(restaurant_id,created_at DESC);
ALTER TABLE tf.subscription_orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE tf.subscription_orders FORCE ROW LEVEL SECURITY;
CREATE POLICY subscription_tenant ON tf.subscription_orders USING(restaurant_id=tf.tenant()) WITH CHECK(restaurant_id=tf.tenant());
-- Only verified gateway events may call this through the Worker; no browser-controlled paid status.
CREATE FUNCTION tf.activate_subscription(p_id uuid,p_link text,p_payment text,p_amount integer) RETURNS boolean LANGUAGE plpgsql AS $$
DECLARE o tf.subscription_orders%ROWTYPE; BEGIN
 SELECT * INTO o FROM tf.subscription_orders WHERE id=p_id AND restaurant_id=tf.tenant() FOR UPDATE;
 IF NOT FOUND OR o.link_id IS DISTINCT FROM p_link OR o.amount<>p_amount THEN RAISE EXCEPTION 'Subscription mismatch' USING ERRCODE='P0001'; END IF;
 IF o.status='PAID' THEN RETURN false; END IF;
 IF o.status<>'PENDING' THEN RAISE EXCEPTION 'Subscription requires review' USING ERRCODE='P0001'; END IF;
 UPDATE tf.subscription_orders SET status='PAID',payment_id=p_payment,paid_at=now() WHERE id=p_id AND restaurant_id=tf.tenant();
 UPDATE tf.restaurants SET plan=o.plan,state=CASE WHEN state='SUSPENDED' THEN state ELSE 'ACTIVE' END,paid_until=greatest(coalesce(paid_until,now()),now())+interval '30 days' WHERE id=tf.tenant();
 RETURN true;
END $$;
COMMIT;
