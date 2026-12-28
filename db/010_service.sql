-- V3 service workflows adapted for UUIDs and restaurant-scoped V4 sessions.
ALTER TABLE tf.dining_tables ADD COLUMN enabled boolean NOT NULL DEFAULT true,
 ADD COLUMN archived_at timestamptz, ADD COLUMN original_label text,
 ADD COLUMN branch text NOT NULL DEFAULT 'Main', ADD COLUMN seats integer NOT NULL DEFAULT 4 CHECK(seats BETWEEN 1 AND 200);
ALTER TABLE tf.order_items ADD COLUMN stage text NOT NULL DEFAULT 'RECEIVED' CHECK(stage IN ('RECEIVED','PREPARING','READY')),
 ADD COLUMN started_at timestamptz;
ALTER TABLE tf.orders ADD COLUMN detached_at timestamptz, ADD COLUMN release_reason text, ADD COLUMN cancel_reason text, ADD COLUMN cancelled_at timestamptz, ADD COLUMN cancelled_by text;
ALTER TABLE tf.menu ADD COLUMN spice text NOT NULL DEFAULT '';
ALTER TABLE tf.offers ADD COLUMN fixed_paise bigint, ADD COLUMN cap_paise bigint;
ALTER TABLE tf.selections ADD COLUMN fixed_paise bigint, ADD COLUMN cap_paise bigint;
ALTER TABLE tf.invoices ADD COLUMN loyalty_hash text;
CREATE TABLE tf.extras(
 restaurant_id uuid NOT NULL,id uuid NOT NULL,session_id uuid NOT NULL,name text NOT NULL,
 qty int NOT NULL CHECK(qty BETWEEN 1 AND 50),note text NOT NULL,created_at timestamptz NOT NULL DEFAULT now(),
 status text NOT NULL DEFAULT 'PENDING' CHECK(status IN ('PENDING','CONFIRMED','CANCELLED')),
 PRIMARY KEY(restaurant_id,id),FOREIGN KEY(restaurant_id,session_id) REFERENCES tf.dining_sessions(restaurant_id,id));
CREATE INDEX extra_session ON tf.extras(restaurant_id,session_id,status);
CREATE TABLE tf.ingredients(restaurant_id uuid NOT NULL REFERENCES tf.restaurants,id uuid NOT NULL DEFAULT gen_random_uuid(),
 name text NOT NULL,unit text NOT NULL, stock numeric(16,3) NOT NULL CHECK(stock>=0),minimum numeric(16,3) NOT NULL DEFAULT 0,
 PRIMARY KEY(restaurant_id,id),UNIQUE(restaurant_id,name));
CREATE TABLE tf.recipes(restaurant_id uuid NOT NULL,menu_id uuid NOT NULL,ingredient_id uuid NOT NULL,quantity numeric(16,3) NOT NULL CHECK(quantity>0),
 PRIMARY KEY(restaurant_id,menu_id,ingredient_id),FOREIGN KEY(restaurant_id,ingredient_id) REFERENCES tf.ingredients,FOREIGN KEY(restaurant_id,menu_id) REFERENCES tf.menu);
CREATE TABLE tf.usage_log(restaurant_id uuid NOT NULL,order_id uuid NOT NULL,ingredient_id uuid NOT NULL,quantity numeric(16,3) NOT NULL,
 PRIMARY KEY(restaurant_id,order_id,ingredient_id),FOREIGN KEY(restaurant_id,ingredient_id) REFERENCES tf.ingredients);
CREATE TABLE tf.purchases(restaurant_id uuid NOT NULL,id uuid NOT NULL,supplier text NOT NULL,ingredient_id uuid NOT NULL,quantity numeric(16,3) NOT NULL CHECK(quantity>0),cost bigint NOT NULL CHECK(cost>=0),created_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(restaurant_id,id),FOREIGN KEY(restaurant_id,ingredient_id) REFERENCES tf.ingredients);
ALTER TABLE tf.extras ENABLE ROW LEVEL SECURITY;
ALTER TABLE tf.extras FORCE ROW LEVEL SECURITY;
CREATE POLICY scoped ON tf.extras USING(restaurant_id=tf.tenant()) WITH CHECK(restaurant_id=tf.tenant());
GRANT SELECT,INSERT,UPDATE ON tf.extras TO tf_runtime;
ALTER TABLE tf.ingredients ENABLE ROW LEVEL SECURITY;
ALTER TABLE tf.ingredients FORCE ROW LEVEL SECURITY;
CREATE POLICY scoped ON tf.ingredients USING(restaurant_id=tf.tenant()) WITH CHECK(restaurant_id=tf.tenant());
GRANT SELECT,INSERT,UPDATE ON tf.ingredients TO tf_runtime;
ALTER TABLE tf.recipes ENABLE ROW LEVEL SECURITY;
ALTER TABLE tf.recipes FORCE ROW LEVEL SECURITY;
CREATE POLICY scoped ON tf.recipes USING(restaurant_id=tf.tenant()) WITH CHECK(restaurant_id=tf.tenant());
GRANT SELECT,INSERT,UPDATE ON tf.recipes TO tf_runtime;
ALTER TABLE tf.usage_log ENABLE ROW LEVEL SECURITY;
ALTER TABLE tf.usage_log FORCE ROW LEVEL SECURITY;
CREATE POLICY scoped ON tf.usage_log USING(restaurant_id=tf.tenant()) WITH CHECK(restaurant_id=tf.tenant());
GRANT SELECT,INSERT,UPDATE ON tf.usage_log TO tf_runtime;
ALTER TABLE tf.purchases ENABLE ROW LEVEL SECURITY;
ALTER TABLE tf.purchases FORCE ROW LEVEL SECURITY;
CREATE POLICY scoped ON tf.purchases USING(restaurant_id=tf.tenant()) WITH CHECK(restaurant_id=tf.tenant());
GRANT SELECT,INSERT,UPDATE ON tf.purchases TO tf_runtime;
GRANT DELETE ON tf.recipes TO tf_runtime;
CREATE OR REPLACE FUNCTION tf.create_table(p_id uuid,p_label text,p_qr text) RETURNS uuid LANGUAGE plpgsql AS $$ DECLARE cap integer; BEGIN
 SELECT CASE plan WHEN 'STARTER' THEN 10 WHEN 'PRO' THEN 50 ELSE 150 END INTO cap FROM tf.restaurants WHERE id=tf.tenant() FOR UPDATE;
 IF (SELECT count(*) FROM tf.dining_tables WHERE restaurant_id=tf.tenant() AND archived_at IS NULL)>=cap THEN RAISE EXCEPTION 'Plan table limit reached' USING ERRCODE='P0001'; END IF;
 INSERT INTO tf.dining_tables(restaurant_id,id,label,qr_token) VALUES(tf.tenant(),p_id,p_label,p_qr);
 INSERT INTO tf.qr_directory VALUES(p_qr,tf.tenant(),p_id);
 RETURN p_id;
END $$;
CREATE OR REPLACE FUNCTION tf.place_order(p_table uuid,p_guest text,p_session uuid,p_request uuid,p_items jsonb,p_source text) RETURNS uuid LANGUAGE plpgsql AS $$
DECLARE s tf.dining_sessions%ROWTYPE; old_id uuid; root_id uuid; oid uuid:=gen_random_uuid(); item jsonb; m tf.menu%ROWTYPE; n integer; v_total bigint:=0; BEGIN
 PERFORM tf.lock_table(p_table);
 IF NOT EXISTS(SELECT 1 FROM tf.dining_tables WHERE restaurant_id=tf.tenant() AND id=p_table AND enabled AND archived_at IS NULL) THEN RAISE EXCEPTION 'Table disabled'; END IF;
 IF p_source='CUSTOMER' THEN
   SELECT * INTO s FROM tf.dining_sessions WHERE restaurant_id=tf.tenant() AND table_id=p_table AND guest_hash=p_guest;
   IF FOUND THEN
     SELECT id INTO old_id FROM tf.orders WHERE restaurant_id=tf.tenant() AND session_id=s.id AND request_id=p_request;
     IF FOUND THEN RETURN old_id; END IF;
     IF s.status<>'OPEN' THEN RAISE EXCEPTION 'Dining session ended' USING ERRCODE='P0001'; END IF;
   ELSE
     IF EXISTS(SELECT 1 FROM tf.dining_sessions WHERE restaurant_id=tf.tenant() AND table_id=p_table AND status='OPEN') THEN RAISE EXCEPTION 'Table already booked' USING ERRCODE='P0001'; END IF;
     INSERT INTO tf.dining_sessions(restaurant_id,table_id,guest_hash) VALUES(tf.tenant(),p_table,p_guest) RETURNING * INTO s;
   END IF;
 ELSIF p_source='WAITER' THEN
   SELECT * INTO s FROM tf.dining_sessions WHERE restaurant_id=tf.tenant() AND id=p_session AND table_id=p_table AND status='OPEN';
   IF NOT FOUND THEN RAISE EXCEPTION 'Dining session no longer open' USING ERRCODE='P0001'; END IF;
   SELECT id INTO old_id FROM tf.orders WHERE restaurant_id=tf.tenant() AND session_id=s.id AND request_id=p_request;
   IF FOUND THEN RETURN old_id; END IF;
 ELSE RAISE EXCEPTION 'Invalid order source' USING ERRCODE='P0001'; END IF;
 IF EXISTS(SELECT 1 FROM tf.invoices WHERE restaurant_id=tf.tenant() AND session_id=s.id) THEN RAISE EXCEPTION 'Bill already generated' USING ERRCODE='P0001'; END IF;
 IF jsonb_typeof(p_items)<>'array' OR jsonb_array_length(p_items) NOT BETWEEN 1 AND 30 THEN RAISE EXCEPTION 'Invalid cart' USING ERRCODE='P0001'; END IF;
 SELECT id INTO root_id FROM tf.orders WHERE restaurant_id=tf.tenant() AND session_id=s.id ORDER BY created_at,id LIMIT 1;
 INSERT INTO tf.orders(restaurant_id,id,session_id,parent_id,request_id,source) VALUES(tf.tenant(),oid,s.id,root_id,p_request,p_source);
 -- Lock menu rows in stable order to avoid deadlocks on cross-table orders.
 FOR item IN SELECT value FROM jsonb_array_elements(p_items) ORDER BY value->>'id' LOOP
   n:=(item->>'qty')::integer;
   IF n IS NULL OR n NOT BETWEEN 1 AND 50 THEN RAISE EXCEPTION 'Invalid quantity' USING ERRCODE='P0001'; END IF;
   SELECT * INTO m FROM tf.menu WHERE restaurant_id=tf.tenant() AND id=(item->>'id')::uuid FOR UPDATE;
   IF NOT FOUND OR NOT m.available THEN RAISE EXCEPTION 'Menu changed. Refresh the menu and select the dish again.'; END IF;
   IF m.stock<n THEN RAISE EXCEPTION '% has only % left. Update the quantity.',m.name,m.stock; END IF;
   IF m.stock IS NOT NULL THEN UPDATE tf.menu SET stock=stock-n WHERE restaurant_id=tf.tenant() AND id=m.id; END IF;
   INSERT INTO tf.order_items(restaurant_id,order_id,menu_id,name,qty,price_paise,stock_tracked,note) VALUES(tf.tenant(),oid,m.id,m.name,n,m.price_paise,m.stock IS NOT NULL,left(coalesce(item->>'note',''),300));
   v_total:=v_total+n::bigint*m.price_paise;
 END LOOP;
 UPDATE tf.orders SET total_paise=v_total WHERE restaurant_id=tf.tenant() AND id=oid;
 RETURN oid;
END $$;
CREATE OR REPLACE FUNCTION tf.set_order_state(p_id uuid,p_expected text,p_next text,p_guest text DEFAULT NULL) RETURNS void LANGUAGE plpgsql AS $$
DECLARE o tf.orders%ROWTYPE; s tf.dining_sessions%ROWTYPE; tid uuid; i record; BEGIN
 SELECT d.table_id INTO tid FROM tf.orders x JOIN tf.dining_sessions d ON d.restaurant_id=x.restaurant_id AND d.id=x.session_id WHERE x.restaurant_id=tf.tenant() AND x.id=p_id;
 IF NOT FOUND THEN RAISE EXCEPTION 'Order not found' USING ERRCODE='P0001'; END IF;
 PERFORM tf.lock_table(tid);
 SELECT * INTO o FROM tf.orders WHERE restaurant_id=tf.tenant() AND id=p_id FOR UPDATE;
 SELECT * INTO s FROM tf.dining_sessions WHERE restaurant_id=tf.tenant() AND id=o.session_id;
 IF p_guest IS NOT NULL AND (s.guest_hash<>p_guest OR p_next<>'CANCELLED') THEN RAISE EXCEPTION 'Order not found' USING ERRCODE='P0001'; END IF;
 IF o.status=p_next AND p_guest IS NOT NULL AND p_next='CANCELLED' THEN RETURN; END IF;
 IF o.status<>p_expected OR (o.detached_at IS NOT NULL AND p_next='CANCELLED') OR (o.detached_at IS NULL AND (s.status<>'OPEN' OR EXISTS(SELECT 1 FROM tf.invoices WHERE restaurant_id=tf.tenant() AND session_id=s.id))) THEN RAISE EXCEPTION 'Order state changed' USING ERRCODE='P0001'; END IF;
 IF NOT ((o.status='RECEIVED' AND p_next IN ('PREPARING','CANCELLED')) OR (o.status='PREPARING' AND p_next='READY') OR (o.status='READY' AND p_next='SERVED')) THEN RAISE EXCEPTION 'Invalid order transition' USING ERRCODE='P0001'; END IF;
 UPDATE tf.orders SET status=p_next, cancelled_at=CASE WHEN p_next='CANCELLED' THEN now() END, cancelled_by=CASE WHEN p_next='CANCELLED' THEN CASE WHEN p_guest IS NULL THEN 'STAFF' ELSE 'GUEST' END END WHERE restaurant_id=tf.tenant() AND id=p_id;
 IF p_next IN ('PREPARING','READY') THEN
   UPDATE tf.order_items SET stage=p_next,started_at=coalesce(started_at,now()) WHERE restaurant_id=tf.tenant() AND order_id=p_id;
 END IF;
 IF p_next='CANCELLED' THEN
   FOR i IN SELECT menu_id,sum(qty)::integer AS qty FROM tf.order_items WHERE restaurant_id=tf.tenant() AND order_id=p_id AND stock_tracked GROUP BY menu_id ORDER BY menu_id LOOP
     UPDATE tf.menu SET stock=stock+i.qty WHERE restaurant_id=tf.tenant() AND id=i.menu_id AND stock IS NOT NULL;
   END LOOP;
   IF NOT EXISTS(SELECT 1 FROM tf.orders WHERE restaurant_id=tf.tenant() AND session_id=s.id AND status<>'CANCELLED') THEN
     UPDATE tf.dining_sessions SET status='CANCELLED',closed_at=now() WHERE restaurant_id=tf.tenant() AND id=s.id;
     UPDATE tf.extras SET status='CANCELLED' WHERE restaurant_id=tf.tenant() AND session_id=s.id AND status='PENDING';
     UPDATE tf.calls SET status='DONE' WHERE restaurant_id=tf.tenant() AND session_id=s.id;
   END IF;
 END IF;
END $$;
CREATE OR REPLACE FUNCTION tf.bill(p_table uuid,p_session uuid,p_extra integer,p_expected bigint) RETURNS uuid LANGUAGE plpgsql AS $$
DECLARE s tf.dining_sessions%ROWTYPE; r tf.restaurants%ROWTYPE; d tf.selections%ROWTYPE; iid uuid; subtotal bigint; off bigint:=0; extra bigint; tax bigint; total bigint; BEGIN
 PERFORM tf.lock_table(p_table);
 SELECT * INTO s FROM tf.dining_sessions WHERE restaurant_id=tf.tenant() AND id=p_session AND table_id=p_table;
 IF NOT FOUND THEN RAISE EXCEPTION 'Session not found' USING ERRCODE='P0001'; END IF;
 SELECT id INTO iid FROM tf.invoices WHERE restaurant_id=tf.tenant() AND session_id=p_session;
 IF FOUND THEN RETURN iid; END IF;
 IF s.status<>'OPEN' OR p_extra NOT BETWEEN 0 AND 9999 THEN RAISE EXCEPTION 'Invalid billing request' USING ERRCODE='P0001'; END IF;
 IF EXISTS(SELECT 1 FROM tf.orders WHERE restaurant_id=tf.tenant() AND session_id=p_session AND detached_at IS NULL AND status NOT IN ('SERVED','CANCELLED')) OR NOT EXISTS(SELECT 1 FROM tf.orders WHERE restaurant_id=tf.tenant() AND session_id=p_session AND (status='SERVED' OR (detached_at IS NOT NULL AND status<>'CANCELLED'))) THEN RAISE EXCEPTION 'Serve all orders before billing' USING ERRCODE='P0001'; END IF;
 IF EXISTS(SELECT 1 FROM tf.extras WHERE restaurant_id=tf.tenant() AND session_id=p_session AND status='PENDING') THEN RAISE EXCEPTION 'Price or cancel pending extras first'; END IF;
 SELECT coalesce(sum(total_paise),0) INTO subtotal FROM tf.orders WHERE restaurant_id=tf.tenant() AND session_id=p_session AND (status='SERVED' OR (detached_at IS NOT NULL AND status<>'CANCELLED'));
 IF subtotal<>p_expected THEN RAISE EXCEPTION 'Order total changed; refresh bill' USING ERRCODE='P0001'; END IF;
 SELECT * INTO d FROM tf.selections WHERE restaurant_id=tf.tenant() AND session_id=p_session;
 IF FOUND AND subtotal>=d.min_paise THEN off:=least(subtotal,coalesce(d.fixed_paise,round(subtotal::numeric*d.bps/10000)),coalesce(d.cap_paise,subtotal)); END IF;
 SELECT * INTO r FROM tf.restaurants WHERE id=tf.tenant();
 extra:=round((subtotal-off)::numeric*p_extra/10000);tax:=round((subtotal-off-extra)::numeric*r.tax_bps/10000);total:=subtotal-off-extra+tax;
 INSERT INTO tf.invoices(restaurant_id,session_id,subtotal,offer_name,voucher_code,offer_discount,extra_bps,extra_discount,tax_bps,tax,total,seller_name,gstin)
 VALUES(tf.tenant(),p_session,subtotal,CASE WHEN off>0 THEN coalesce(d.name,'') ELSE '' END,CASE WHEN off>0 THEN coalesce(d.code,'') ELSE '' END,off,p_extra,extra,r.tax_bps,tax,total,r.name,r.gstin) RETURNING id INTO iid;
 IF total=0 THEN PERFORM tf.close_session(p_session); END IF;
 RETURN iid;
END $$;
CREATE OR REPLACE FUNCTION tf.select_offer(p_table uuid,p_guest text,p_code text,p_offer uuid) RETURNS void LANGUAGE plpgsql AS $$
DECLARE sid uuid; d tf.offers%ROWTYPE; BEGIN
 PERFORM tf.lock_table(p_table);
 SELECT id INTO sid FROM tf.dining_sessions WHERE restaurant_id=tf.tenant() AND table_id=p_table AND guest_hash=p_guest AND status='OPEN';
 IF NOT FOUND OR EXISTS(SELECT 1 FROM tf.invoices WHERE restaurant_id=tf.tenant() AND session_id=sid) THEN RAISE EXCEPTION 'Order first; discounts lock at billing' USING ERRCODE='P0001'; END IF;
 IF p_code='' AND p_offer IS NULL THEN DELETE FROM tf.selections WHERE restaurant_id=tf.tenant() AND session_id=sid; RETURN; END IF;
 SELECT * INTO d FROM tf.offers WHERE restaurant_id=tf.tenant() AND active AND ((p_code<>'' AND code=p_code) OR (p_code='' AND code='' AND id=p_offer));
 IF NOT FOUND THEN RAISE EXCEPTION 'Offer unavailable' USING ERRCODE='P0001'; END IF;
 INSERT INTO tf.selections VALUES(tf.tenant(),sid,d.name,d.code,d.bps,d.min_paise,d.fixed_paise,d.cap_paise) ON CONFLICT(restaurant_id,session_id) DO UPDATE SET name=excluded.name,code=excluded.code,bps=excluded.bps,min_paise=excluded.min_paise,fixed_paise=excluded.fixed_paise,cap_paise=excluded.cap_paise;
END $$;

-- Snapshot actual consumption so editing a recipe cannot inflate a later refund.
CREATE FUNCTION tf.consume_recipe(oid uuid,mid uuid,n int) RETURNS void LANGUAGE plpgsql AS $$
DECLARE part record; BEGIN
 FOR part IN SELECT ingredient_id,quantity*n used FROM tf.recipes WHERE restaurant_id=tf.tenant() AND menu_id=mid ORDER BY ingredient_id LOOP
   UPDATE tf.ingredients SET stock=stock-part.used WHERE restaurant_id=tf.tenant() AND id=part.ingredient_id AND stock>=part.used;
   IF NOT FOUND THEN RAISE EXCEPTION 'Kitchen ingredient unavailable. Please ask the waiter.'; END IF;
   INSERT INTO tf.usage_log VALUES(tf.tenant(),oid,part.ingredient_id,part.used)
   ON CONFLICT(restaurant_id,order_id,ingredient_id) DO UPDATE SET quantity=tf.usage_log.quantity+excluded.quantity;
 END LOOP;
END $$;

CREATE FUNCTION tf.recipe_event() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE line jsonb; part record; BEGIN
 IF NEW.restaurant_id IS DISTINCT FROM tf.tenant() THEN RAISE EXCEPTION 'Invalid restaurant'; END IF;
 IF TG_OP='UPDATE' THEN
  IF NEW.status='CANCELLED' AND OLD.status<>'CANCELLED' THEN
    FOR part IN SELECT * FROM tf.usage_log WHERE restaurant_id=NEW.restaurant_id AND order_id=NEW.id ORDER BY ingredient_id LOOP
      UPDATE tf.ingredients SET stock=stock+part.quantity WHERE restaurant_id=NEW.restaurant_id AND id=part.ingredient_id;
    END LOOP;
  END IF;
 ELSIF TG_TABLE_NAME='order_items' THEN
   IF NEW.menu_id IS NOT NULL THEN PERFORM tf.consume_recipe(NEW.order_id,NEW.menu_id,NEW.qty); END IF;
 ELSE
   FOR line IN SELECT value FROM jsonb_array_elements(NEW.items) LOOP
     PERFORM tf.consume_recipe(NEW.id,(line->>'id')::uuid,(line->>'qty')::integer);
   END LOOP;
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER consume_item AFTER INSERT ON tf.order_items FOR EACH ROW EXECUTE FUNCTION tf.recipe_event();
CREATE TRIGGER refund_item AFTER UPDATE OF status ON tf.orders FOR EACH ROW EXECUTE FUNCTION tf.recipe_event();
CREATE TRIGGER online_usage AFTER INSERT OR UPDATE OF status ON tf.web_orders FOR EACH ROW EXECUTE FUNCTION tf.recipe_event();

CREATE FUNCTION tf.advance_item(oid uuid,iid uuid,target text) RETURNS void LANGUAGE plpgsql AS $$
DECLARE tid uuid; st text; BEGIN
 SELECT s.table_id INTO tid FROM tf.dining_sessions s JOIN tf.orders o ON o.restaurant_id=s.restaurant_id AND o.session_id=s.id WHERE o.restaurant_id=tf.tenant() AND o.id=oid;
 PERFORM tf.lock_table(tid);
 SELECT status INTO st FROM tf.orders WHERE restaurant_id=tf.tenant() AND id=oid FOR UPDATE;
 IF st NOT IN ('RECEIVED','PREPARING') THEN RAISE EXCEPTION 'Order changed'; END IF;
 UPDATE tf.order_items SET stage=target,started_at=coalesce(started_at,now()) WHERE restaurant_id=tf.tenant() AND order_id=oid AND id=iid
   AND ((stage='RECEIVED' AND target='PREPARING') OR (stage='PREPARING' AND target='READY'));
 IF NOT FOUND THEN RAISE EXCEPTION 'Item changed'; END IF;
 UPDATE tf.orders SET status=CASE WHEN EXISTS(SELECT 1 FROM tf.order_items WHERE restaurant_id=tf.tenant() AND order_id=oid AND stage<>'READY') THEN 'PREPARING' ELSE 'READY' END WHERE restaurant_id=tf.tenant() AND id=oid;
END $$;

CREATE FUNCTION tf.waiter_extra(tid uuid,sid uuid,eid uuid,dish text,n int,instructions text,price int,cancel boolean)
RETURNS void LANGUAGE plpgsql AS $$
DECLARE x tf.extras%ROWTYPE; root uuid; oid uuid:=gen_random_uuid(); BEGIN
 PERFORM tf.lock_table(tid);
 IF NOT EXISTS(SELECT 1 FROM tf.dining_sessions WHERE restaurant_id=tf.tenant() AND id=sid AND table_id=tid AND status='OPEN')
 OR EXISTS(SELECT 1 FROM tf.invoices WHERE restaurant_id=tf.tenant() AND session_id=sid) THEN RAISE EXCEPTION 'Session closed for ordering'; END IF;
 SELECT id INTO root FROM tf.orders WHERE restaurant_id=tf.tenant() AND session_id=sid ORDER BY created_at,id LIMIT 1;
 IF root IS NULL THEN RAISE EXCEPTION 'Order first'; END IF;
 IF dish<>'' THEN
   INSERT INTO tf.extras(restaurant_id,id,session_id,name,qty,note) VALUES(tf.tenant(),eid,sid,dish,n,instructions) ON CONFLICT DO NOTHING;
 END IF;
 SELECT * INTO x FROM tf.extras WHERE restaurant_id=tf.tenant() AND session_id=sid AND id=eid FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Extra not found'; END IF;
 IF x.status<>'PENDING' THEN RETURN; END IF;
 IF cancel THEN UPDATE tf.extras SET status='CANCELLED' WHERE restaurant_id=tf.tenant() AND id=eid; RETURN; END IF;
 IF price IS NULL THEN RETURN; END IF;
 INSERT INTO tf.orders(restaurant_id,id,session_id,parent_id,request_id,source,total_paise) VALUES(tf.tenant(),oid,sid,root,eid,'WAITER',x.qty*price);
 INSERT INTO tf.order_items(restaurant_id,order_id,name,qty,price_paise,note) VALUES(tf.tenant(),oid,x.name,x.qty,price,x.note);
 UPDATE tf.extras SET status='CONFIRMED' WHERE restaurant_id=tf.tenant() AND id=eid;
END $$;
REVOKE ALL ON FUNCTION tf.consume_recipe(uuid,uuid,int),tf.recipe_event(),tf.advance_item(uuid,uuid,text),tf.waiter_extra(uuid,uuid,uuid,text,int,text,int,boolean) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION tf.consume_recipe(uuid,uuid,int),tf.recipe_event(),tf.advance_item(uuid,uuid,text),tf.waiter_extra(uuid,uuid,uuid,text,int,text,int,boolean) TO tf_runtime;

CREATE FUNCTION tf.release_dining(tid uuid,sid uuid,override_active boolean,why text,actor uuid)
RETURNS uuid LANGUAGE plpgsql AS $$
DECLARE iid uuid; expected bigint; BEGIN
 PERFORM tf.lock_table(tid);
 IF NOT EXISTS(SELECT 1 FROM tf.dining_sessions WHERE restaurant_id=tf.tenant() AND table_id=tid AND id=sid AND status='OPEN') THEN RAISE EXCEPTION 'Session changed. Refresh tables.'; END IF;
 IF override_active THEN
  IF coalesce(trim(why),'')='' THEN RAISE EXCEPTION 'Reason required'; END IF;
  UPDATE tf.extras SET status='CANCELLED' WHERE restaurant_id=tf.tenant() AND session_id=sid AND status='PENDING';
  UPDATE tf.orders SET detached_at=now(),release_reason=why WHERE restaurant_id=tf.tenant() AND session_id=sid AND status NOT IN ('CANCELLED','SERVED');
 END IF;
 SELECT sum(total_paise) INTO expected FROM tf.orders WHERE restaurant_id=tf.tenant() AND session_id=sid AND status<>'CANCELLED';
 IF expected IS NULL THEN RAISE EXCEPTION 'No orders'; END IF;
 iid:=tf.bill(tid,sid,0,expected);
 PERFORM tf.close_session(sid);
 INSERT INTO tf.audit(restaurant_id,actor_id,event) VALUES(tf.tenant(),actor,CASE WHEN override_active THEN 'POS_OVERRIDE:' ELSE 'TABLE_RELEASE:' END||sid::text);
 RETURN iid;
END $$;
REVOKE ALL ON FUNCTION tf.release_dining(uuid,uuid,boolean,text,uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION tf.release_dining(uuid,uuid,boolean,text,uuid) TO tf_runtime;
