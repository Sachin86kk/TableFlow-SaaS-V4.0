BEGIN;
ALTER TABLE tf.restaurants ADD COLUMN logo_id uuid, ADD COLUMN cover_id uuid;
ALTER TABLE tf.menu ADD COLUMN photo_id uuid;
CREATE TABLE tf.photos(
 restaurant_id uuid NOT NULL REFERENCES tf.restaurants(id),slot text NOT NULL,
 id uuid NOT NULL, content text NOT NULL CHECK(length(content)<=400000),
 PRIMARY KEY(restaurant_id,slot),UNIQUE(restaurant_id,id)
);
CREATE TABLE tf.web_orders(
 restaurant_id uuid NOT NULL REFERENCES tf.restaurants(id), id uuid NOT NULL DEFAULT gen_random_uuid(),
 request_hash text NOT NULL, customer text NOT NULL,phone text NOT NULL,address text NOT NULL,
 fulfillment text NOT NULL CHECK(fulfillment IN ('PICKUP','DELIVERY')),items jsonb NOT NULL,
 status text NOT NULL DEFAULT 'RECEIVED' CHECK(status IN ('RECEIVED','PREPARING','READY','DISPATCHED','COMPLETED','CANCELLED')),
 completed_at timestamptz,subtotal bigint NOT NULL,tax bigint NOT NULL,total bigint NOT NULL,created_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(restaurant_id,id),UNIQUE(restaurant_id,request_hash)
);
CREATE INDEX web_order_queue ON tf.web_orders(restaurant_id,created_at DESC);
ALTER TABLE tf.photos ENABLE ROW LEVEL SECURITY;
ALTER TABLE tf.photos FORCE ROW LEVEL SECURITY;
ALTER TABLE tf.web_orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE tf.web_orders FORCE ROW LEVEL SECURITY;
CREATE POLICY photo_scope ON tf.photos USING(restaurant_id=tf.tenant()) WITH CHECK(restaurant_id=tf.tenant());
CREATE POLICY web_order_scope ON tf.web_orders USING(restaurant_id=tf.tenant()) WITH CHECK(restaurant_id=tf.tenant());
GRANT SELECT,INSERT,UPDATE ON tf.photos,tf.web_orders TO tf_runtime;
GRANT DELETE ON tf.photos TO tf_runtime;

CREATE FUNCTION tf.checkout_web(req text,cart jsonb,buyer text,tel text,addr text,mode text,expected bigint)
RETURNS uuid LANGUAGE plpgsql AS $$
DECLARE r tf.restaurants%ROWTYPE; m tf.menu%ROWTYPE; i jsonb; n integer; oid uuid; lines jsonb:='[]'; sub bigint:=0; gst bigint;
BEGIN
 SELECT * INTO STRICT r FROM tf.restaurants WHERE id=tf.tenant() FOR UPDATE;
 SELECT id INTO oid FROM tf.web_orders WHERE restaurant_id=r.id AND request_hash=req;
 IF FOUND THEN RETURN oid; END IF;
 IF r.state='SUSPENDED' OR (r.state='TRIAL' AND r.trial_until<=now()) OR (r.state='ACTIVE' AND r.paid_until<=now())
 OR coalesce(r.website->>'ordering','Pickup')='Paused' OR (mode='DELIVERY' AND coalesce(r.website->>'ordering','Pickup')<>'Pickup and delivery') THEN
  RAISE EXCEPTION 'Ordering option unavailable'; END IF;
 IF jsonb_array_length(cart) NOT BETWEEN 1 AND 30 THEN RAISE EXCEPTION 'Invalid cart'; END IF;
 FOR i IN SELECT value FROM jsonb_array_elements(cart) ORDER BY value->>'id' LOOP
  n:=(i->>'qty')::integer;
  SELECT * INTO m FROM tf.menu WHERE restaurant_id=r.id AND id=(i->>'id')::uuid FOR UPDATE;
  IF NOT FOUND OR n IS NULL OR n NOT BETWEEN 1 AND 50 OR NOT m.available OR m.stock<n THEN RAISE EXCEPTION 'Item unavailable or insufficient stock'; END IF;
  IF m.price_paise IS DISTINCT FROM (i->>'price')::integer THEN RAISE EXCEPTION 'Prices changed. Refresh your cart.'; END IF;
  IF m.stock IS NOT NULL THEN UPDATE tf.menu SET stock=stock-n WHERE restaurant_id=r.id AND id=m.id; END IF;
  lines:=lines||jsonb_build_object('id',m.id,'name',m.name,'qty',n,'price',m.price_paise,'tracked',m.stock IS NOT NULL);
  sub:=sub+n::bigint*m.price_paise;
 END LOOP;
 gst:=round(sub*r.tax_bps/10000.0);
 IF expected IS DISTINCT FROM sub+gst THEN RAISE EXCEPTION 'Total changed. Refresh your cart.'; END IF;
 INSERT INTO tf.web_orders(restaurant_id,request_hash,customer,phone,address,fulfillment,items,subtotal,tax,total)
 VALUES(r.id,req,buyer,tel,addr,mode,lines,sub,gst,sub+gst) RETURNING id INTO oid;
 RETURN oid;
END $$;
CREATE FUNCTION tf.advance_web(oid uuid,target text,actor uuid) RETURNS void LANGUAGE plpgsql AS $$
DECLARE o tf.web_orders%ROWTYPE; i jsonb;
BEGIN
 SELECT * INTO o FROM tf.web_orders WHERE restaurant_id=tf.tenant() AND id=oid FOR UPDATE;
 IF NOT FOUND OR NOT ((o.status='RECEIVED' AND target IN ('PREPARING','CANCELLED')) OR
 (o.status='PREPARING' AND target='READY') OR
 (o.status='READY' AND ((o.fulfillment='DELIVERY' AND target='DISPATCHED') OR (o.fulfillment='PICKUP' AND target='COMPLETED'))) OR
 (o.status='DISPATCHED' AND target='COMPLETED')) THEN RAISE EXCEPTION 'Order state changed'; END IF;
 IF target='CANCELLED' THEN
  FOR i IN SELECT value FROM jsonb_array_elements(o.items) ORDER BY value->>'id' LOOP
   IF (i->>'tracked')::boolean THEN UPDATE tf.menu SET stock=stock+(i->>'qty')::integer WHERE restaurant_id=o.restaurant_id AND id=(i->>'id')::uuid; END IF;
  END LOOP;
 END IF;
 UPDATE tf.web_orders SET status=target,completed_at=CASE WHEN target='COMPLETED' THEN now() END WHERE restaurant_id=o.restaurant_id AND id=oid;
 INSERT INTO tf.audit(restaurant_id,actor_id,event) VALUES(o.restaurant_id,actor,'WEB_'||target||':'||oid);
END $$;
REVOKE ALL ON FUNCTION tf.checkout_web(text,jsonb,text,text,text,text,bigint),tf.advance_web(uuid,text,uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION tf.checkout_web(text,jsonb,text,text,text,text,bigint),tf.advance_web(uuid,text,uuid) TO tf_runtime;
COMMIT;
