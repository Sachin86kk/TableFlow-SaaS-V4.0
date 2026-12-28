BEGIN;
ALTER TABLE tf.restaurants ADD COLUMN tax_bps integer NOT NULL DEFAULT 0 CHECK(tax_bps BETWEEN 0 AND 2800), ADD COLUMN gstin text NOT NULL DEFAULT '', ADD COLUMN upi_id text NOT NULL DEFAULT '';
ALTER TABLE tf.menu ADD COLUMN stock integer CHECK(stock>=0), ADD COLUMN prep_minutes integer NOT NULL DEFAULT 15 CHECK(prep_minutes BETWEEN 1 AND 180);
CREATE TABLE tf.dining_tables(restaurant_id uuid NOT NULL REFERENCES tf.restaurants(id), id uuid NOT NULL, label text NOT NULL CHECK(length(label) BETWEEN 1 AND 60), qr_token text NOT NULL UNIQUE CHECK(qr_token ~ '^[a-f0-9]{64}$'), PRIMARY KEY(restaurant_id,id), UNIQUE(restaurant_id,label));
-- Public QR resolution contains no customer or staff information.
CREATE TABLE tf.qr_directory(token text PRIMARY KEY, restaurant_id uuid NOT NULL, table_id uuid NOT NULL, FOREIGN KEY(restaurant_id,table_id) REFERENCES tf.dining_tables(restaurant_id,id));
CREATE TABLE tf.dining_sessions(restaurant_id uuid NOT NULL,id uuid NOT NULL DEFAULT gen_random_uuid(),table_id uuid NOT NULL,guest_hash text NOT NULL,status text NOT NULL DEFAULT 'OPEN' CHECK(status IN ('OPEN','CLOSED','CANCELLED')),created_at timestamptz NOT NULL DEFAULT now(),closed_at timestamptz,PRIMARY KEY(restaurant_id,id),UNIQUE(restaurant_id,table_id,guest_hash),FOREIGN KEY(restaurant_id,table_id) REFERENCES tf.dining_tables(restaurant_id,id));
CREATE UNIQUE INDEX one_open_table ON tf.dining_sessions(restaurant_id,table_id) WHERE status='OPEN';
CREATE TABLE tf.orders(restaurant_id uuid NOT NULL,id uuid NOT NULL DEFAULT gen_random_uuid(),session_id uuid NOT NULL,parent_id uuid,request_id uuid NOT NULL,source text NOT NULL CHECK(source IN ('CUSTOMER','WAITER')),status text NOT NULL DEFAULT 'RECEIVED' CHECK(status IN ('RECEIVED','PREPARING','READY','SERVED','CANCELLED')),total_paise bigint NOT NULL DEFAULT 0 CHECK(total_paise>=0),created_at timestamptz NOT NULL DEFAULT now(),PRIMARY KEY(restaurant_id,id),UNIQUE(restaurant_id,session_id,request_id),FOREIGN KEY(restaurant_id,session_id) REFERENCES tf.dining_sessions(restaurant_id,id),FOREIGN KEY(restaurant_id,parent_id) REFERENCES tf.orders(restaurant_id,id));
CREATE TABLE tf.order_items(restaurant_id uuid NOT NULL,id uuid NOT NULL DEFAULT gen_random_uuid(),order_id uuid NOT NULL,menu_id uuid,name text NOT NULL,qty integer NOT NULL CHECK(qty BETWEEN 1 AND 50),price_paise integer NOT NULL CHECK(price_paise BETWEEN 0 AND 10000000),stock_tracked boolean NOT NULL DEFAULT false,note text NOT NULL DEFAULT '' CHECK(length(note)<=300),PRIMARY KEY(restaurant_id,id),FOREIGN KEY(restaurant_id,order_id) REFERENCES tf.orders(restaurant_id,id),FOREIGN KEY(restaurant_id,menu_id) REFERENCES tf.menu(restaurant_id,id));
CREATE TABLE tf.calls(restaurant_id uuid NOT NULL,id uuid NOT NULL DEFAULT gen_random_uuid(),session_id uuid NOT NULL,kind text NOT NULL CHECK(kind IN ('WAITER','BILL')),status text NOT NULL DEFAULT 'OPEN' CHECK(status IN ('OPEN','DONE')),created_at timestamptz NOT NULL DEFAULT now(),PRIMARY KEY(restaurant_id,id),FOREIGN KEY(restaurant_id,session_id) REFERENCES tf.dining_sessions(restaurant_id,id));
CREATE UNIQUE INDEX one_open_call ON tf.calls(restaurant_id,session_id,kind) WHERE status='OPEN';
CREATE TABLE tf.offers(restaurant_id uuid NOT NULL REFERENCES tf.restaurants(id),id uuid NOT NULL DEFAULT gen_random_uuid(),name text NOT NULL,code text NOT NULL DEFAULT '',bps integer NOT NULL CHECK(bps BETWEEN 1 AND 10000),min_paise bigint NOT NULL DEFAULT 0 CHECK(min_paise>=0),active boolean NOT NULL DEFAULT true,PRIMARY KEY(restaurant_id,id));
CREATE UNIQUE INDEX unique_voucher ON tf.offers(restaurant_id,code) WHERE code<>'';
CREATE TABLE tf.selections(restaurant_id uuid NOT NULL,session_id uuid NOT NULL,name text NOT NULL,code text NOT NULL,bps integer NOT NULL,min_paise bigint NOT NULL,PRIMARY KEY(restaurant_id,session_id),FOREIGN KEY(restaurant_id,session_id) REFERENCES tf.dining_sessions(restaurant_id,id));
CREATE TABLE tf.invoices(restaurant_id uuid NOT NULL,id uuid NOT NULL DEFAULT gen_random_uuid(),session_id uuid NOT NULL,subtotal bigint NOT NULL,offer_name text NOT NULL DEFAULT '',voucher_code text NOT NULL DEFAULT '',offer_discount bigint NOT NULL DEFAULT 0,extra_bps integer NOT NULL DEFAULT 0,extra_discount bigint NOT NULL DEFAULT 0,tax_bps integer NOT NULL,tax bigint NOT NULL,total bigint NOT NULL CHECK(total>=0),seller_name text NOT NULL,gstin text NOT NULL DEFAULT '',created_at timestamptz NOT NULL DEFAULT now(),PRIMARY KEY(restaurant_id,id),UNIQUE(restaurant_id,session_id),FOREIGN KEY(restaurant_id,session_id) REFERENCES tf.dining_sessions(restaurant_id,id));
CREATE TABLE tf.payments(restaurant_id uuid NOT NULL,id uuid NOT NULL DEFAULT gen_random_uuid(),invoice_id uuid NOT NULL,request_id uuid NOT NULL,amount bigint NOT NULL CHECK(amount>0),method text NOT NULL CHECK(method IN ('CASH','UPI','CARD')),reference text NOT NULL DEFAULT '',actor_id uuid NOT NULL,created_at timestamptz NOT NULL DEFAULT now(),PRIMARY KEY(restaurant_id,id),UNIQUE(restaurant_id,invoice_id,request_id),FOREIGN KEY(restaurant_id,invoice_id) REFERENCES tf.invoices(restaurant_id,id),FOREIGN KEY(restaurant_id,actor_id) REFERENCES tf.accounts(restaurant_id,id));
CREATE UNIQUE INDEX unique_payment_ref ON tf.payments(restaurant_id,reference) WHERE reference<>'';
CREATE INDEX order_session ON tf.orders(restaurant_id,session_id,created_at);
CREATE INDEX orders_daily ON tf.orders(restaurant_id,created_at);
CREATE INDEX payments_daily ON tf.payments(restaurant_id,created_at);
CREATE INDEX items_order ON tf.order_items(restaurant_id,order_id);
DO $$ DECLARE t text; BEGIN FOREACH t IN ARRAY ARRAY['dining_tables','dining_sessions','orders','order_items','calls','offers','selections','invoices','payments'] LOOP
 EXECUTE format('ALTER TABLE tf.%I ENABLE ROW LEVEL SECURITY',t);
 EXECUTE format('ALTER TABLE tf.%I FORCE ROW LEVEL SECURITY',t);
 EXECUTE format('CREATE POLICY tenant_guard ON tf.%I USING (restaurant_id=nullif(current_setting(''tf.tenant'',true),'''')::uuid) WITH CHECK (restaurant_id=nullif(current_setting(''tf.tenant'',true),'''')::uuid)',t);
END LOOP; END $$;
CREATE FUNCTION tf.tenant() RETURNS uuid LANGUAGE sql STABLE AS $$ SELECT nullif(current_setting('tf.tenant',true),'')::uuid $$;
CREATE FUNCTION tf.lock_table(p_table uuid) RETURNS void LANGUAGE plpgsql AS $$ BEGIN
 PERFORM 1 FROM tf.dining_tables WHERE restaurant_id=tf.tenant() AND id=p_table FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Table not found' USING ERRCODE='P0001'; END IF;
END $$;
CREATE FUNCTION tf.create_table(p_id uuid,p_label text,p_qr text) RETURNS uuid LANGUAGE plpgsql AS $$ DECLARE cap integer; BEGIN
 SELECT CASE plan WHEN 'STARTER' THEN 10 WHEN 'PRO' THEN 50 ELSE 150 END INTO cap FROM tf.restaurants WHERE id=tf.tenant() FOR UPDATE;
 IF (SELECT count(*) FROM tf.dining_tables WHERE restaurant_id=tf.tenant())>=cap THEN RAISE EXCEPTION 'Plan table limit reached' USING ERRCODE='P0001'; END IF;
 INSERT INTO tf.dining_tables(restaurant_id,id,label,qr_token) VALUES(tf.tenant(),p_id,p_label,p_qr);
 INSERT INTO tf.qr_directory VALUES(p_qr,tf.tenant(),p_id);
 RETURN p_id;
END $$;
CREATE FUNCTION tf.place_order(p_table uuid,p_guest text,p_session uuid,p_request uuid,p_items jsonb,p_source text) RETURNS uuid LANGUAGE plpgsql AS $$
DECLARE s tf.dining_sessions%ROWTYPE; old_id uuid; root_id uuid; oid uuid:=gen_random_uuid(); item jsonb; m tf.menu%ROWTYPE; n integer; v_total bigint:=0; BEGIN
 PERFORM tf.lock_table(p_table);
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
   IF NOT FOUND OR NOT m.available OR (m.stock IS NOT NULL AND m.stock<n) THEN RAISE EXCEPTION 'Item unavailable or insufficient stock' USING ERRCODE='P0001'; END IF;
   IF m.stock IS NOT NULL THEN UPDATE tf.menu SET stock=stock-n WHERE restaurant_id=tf.tenant() AND id=m.id; END IF;
   INSERT INTO tf.order_items(restaurant_id,order_id,menu_id,name,qty,price_paise,stock_tracked,note) VALUES(tf.tenant(),oid,m.id,m.name,n,m.price_paise,m.stock IS NOT NULL,left(coalesce(item->>'note',''),300));
   v_total:=v_total+n::bigint*m.price_paise;
 END LOOP;
 UPDATE tf.orders SET total_paise=v_total WHERE restaurant_id=tf.tenant() AND id=oid;
 RETURN oid;
END $$;
CREATE FUNCTION tf.set_order_state(p_id uuid,p_expected text,p_next text,p_guest text DEFAULT NULL) RETURNS void LANGUAGE plpgsql AS $$
DECLARE o tf.orders%ROWTYPE; s tf.dining_sessions%ROWTYPE; tid uuid; i record; BEGIN
 SELECT d.table_id INTO tid FROM tf.orders x JOIN tf.dining_sessions d ON d.restaurant_id=x.restaurant_id AND d.id=x.session_id WHERE x.restaurant_id=tf.tenant() AND x.id=p_id;
 IF NOT FOUND THEN RAISE EXCEPTION 'Order not found' USING ERRCODE='P0001'; END IF;
 PERFORM tf.lock_table(tid);
 SELECT * INTO o FROM tf.orders WHERE restaurant_id=tf.tenant() AND id=p_id FOR UPDATE;
 SELECT * INTO s FROM tf.dining_sessions WHERE restaurant_id=tf.tenant() AND id=o.session_id;
 IF p_guest IS NOT NULL AND (s.guest_hash<>p_guest OR p_next<>'CANCELLED') THEN RAISE EXCEPTION 'Order not found' USING ERRCODE='P0001'; END IF;
 IF o.status=p_next AND p_guest IS NOT NULL AND p_next='CANCELLED' THEN RETURN; END IF;
 IF s.status<>'OPEN' OR o.status<>p_expected OR EXISTS(SELECT 1 FROM tf.invoices WHERE restaurant_id=tf.tenant() AND session_id=s.id) THEN RAISE EXCEPTION 'Order state changed' USING ERRCODE='P0001'; END IF;
 IF NOT ((o.status='RECEIVED' AND p_next IN ('PREPARING','CANCELLED')) OR (o.status='PREPARING' AND p_next='READY') OR (o.status='READY' AND p_next='SERVED')) THEN RAISE EXCEPTION 'Invalid order transition' USING ERRCODE='P0001'; END IF;
 UPDATE tf.orders SET status=p_next WHERE restaurant_id=tf.tenant() AND id=p_id;
 IF p_next='CANCELLED' THEN
   FOR i IN SELECT menu_id,sum(qty)::integer AS qty FROM tf.order_items WHERE restaurant_id=tf.tenant() AND order_id=p_id AND stock_tracked GROUP BY menu_id ORDER BY menu_id LOOP
     UPDATE tf.menu SET stock=stock+i.qty WHERE restaurant_id=tf.tenant() AND id=i.menu_id AND stock IS NOT NULL;
   END LOOP;
   IF NOT EXISTS(SELECT 1 FROM tf.orders WHERE restaurant_id=tf.tenant() AND session_id=s.id AND status<>'CANCELLED') THEN
     UPDATE tf.dining_sessions SET status='CANCELLED',closed_at=now() WHERE restaurant_id=tf.tenant() AND id=s.id;
     UPDATE tf.calls SET status='DONE' WHERE restaurant_id=tf.tenant() AND session_id=s.id;
   END IF;
 END IF;
END $$;
CREATE FUNCTION tf.close_session(p_session uuid) RETURNS void LANGUAGE plpgsql AS $$ BEGIN
 UPDATE tf.dining_sessions SET status='CLOSED',closed_at=now() WHERE restaurant_id=tf.tenant() AND id=p_session AND status='OPEN';
 UPDATE tf.calls SET status='DONE' WHERE restaurant_id=tf.tenant() AND session_id=p_session;
END $$;
CREATE FUNCTION tf.bill(p_table uuid,p_session uuid,p_extra integer,p_expected bigint) RETURNS uuid LANGUAGE plpgsql AS $$
DECLARE s tf.dining_sessions%ROWTYPE; r tf.restaurants%ROWTYPE; d tf.selections%ROWTYPE; iid uuid; subtotal bigint; off bigint:=0; extra bigint; tax bigint; total bigint; BEGIN
 PERFORM tf.lock_table(p_table);
 SELECT * INTO s FROM tf.dining_sessions WHERE restaurant_id=tf.tenant() AND id=p_session AND table_id=p_table;
 IF NOT FOUND THEN RAISE EXCEPTION 'Session not found' USING ERRCODE='P0001'; END IF;
 SELECT id INTO iid FROM tf.invoices WHERE restaurant_id=tf.tenant() AND session_id=p_session;
 IF FOUND THEN RETURN iid; END IF;
 IF s.status<>'OPEN' OR p_extra NOT BETWEEN 0 AND 9999 THEN RAISE EXCEPTION 'Invalid billing request' USING ERRCODE='P0001'; END IF;
 IF EXISTS(SELECT 1 FROM tf.orders WHERE restaurant_id=tf.tenant() AND session_id=p_session AND status NOT IN ('SERVED','CANCELLED')) OR NOT EXISTS(SELECT 1 FROM tf.orders WHERE restaurant_id=tf.tenant() AND session_id=p_session AND status='SERVED') THEN RAISE EXCEPTION 'Serve all orders before billing' USING ERRCODE='P0001'; END IF;
 SELECT coalesce(sum(total_paise),0) INTO subtotal FROM tf.orders WHERE restaurant_id=tf.tenant() AND session_id=p_session AND status='SERVED';
 IF subtotal<>p_expected THEN RAISE EXCEPTION 'Order total changed; refresh bill' USING ERRCODE='P0001'; END IF;
 SELECT * INTO d FROM tf.selections WHERE restaurant_id=tf.tenant() AND session_id=p_session;
 IF FOUND AND subtotal>=d.min_paise THEN off:=round(subtotal::numeric*d.bps/10000); END IF;
 SELECT * INTO r FROM tf.restaurants WHERE id=tf.tenant();
 extra:=round((subtotal-off)::numeric*p_extra/10000);tax:=round((subtotal-off-extra)::numeric*r.tax_bps/10000);total:=subtotal-off-extra+tax;
 INSERT INTO tf.invoices(restaurant_id,session_id,subtotal,offer_name,voucher_code,offer_discount,extra_bps,extra_discount,tax_bps,tax,total,seller_name,gstin)
 VALUES(tf.tenant(),p_session,subtotal,CASE WHEN off>0 THEN coalesce(d.name,'') ELSE '' END,CASE WHEN off>0 THEN coalesce(d.code,'') ELSE '' END,off,p_extra,extra,r.tax_bps,tax,total,r.name,r.gstin) RETURNING id INTO iid;
 IF total=0 THEN PERFORM tf.close_session(p_session); END IF;
 RETURN iid;
END $$;
CREATE FUNCTION tf.collect(p_invoice uuid,p_request uuid,p_amount bigint,p_method text,p_ref text,p_actor uuid) RETURNS jsonb LANGUAGE plpgsql AS $$
DECLARE b tf.invoices%ROWTYPE; tid uuid; paid bigint; pid uuid; BEGIN
 SELECT d.table_id INTO tid FROM tf.invoices x JOIN tf.dining_sessions d ON d.restaurant_id=x.restaurant_id AND d.id=x.session_id WHERE x.restaurant_id=tf.tenant() AND x.id=p_invoice;
 IF NOT FOUND THEN RAISE EXCEPTION 'Invoice not found' USING ERRCODE='P0001'; END IF;
 PERFORM tf.lock_table(tid);
 SELECT * INTO b FROM tf.invoices WHERE restaurant_id=tf.tenant() AND id=p_invoice FOR UPDATE;
 SELECT id INTO pid FROM tf.payments WHERE restaurant_id=tf.tenant() AND invoice_id=p_invoice AND request_id=p_request;
 SELECT coalesce(sum(amount),0) INTO paid FROM tf.payments WHERE restaurant_id=tf.tenant() AND invoice_id=p_invoice;
 IF pid IS NOT NULL THEN RETURN jsonb_build_object('paid',paid,'total',b.total,'settled',paid=b.total); END IF;
 IF p_amount<=0 OR p_amount>b.total-paid OR p_method NOT IN ('CASH','UPI','CARD') OR (p_method<>'CASH' AND length(trim(p_ref))=0) THEN RAISE EXCEPTION 'Invalid payment or exceeds balance' USING ERRCODE='P0001'; END IF;
 INSERT INTO tf.payments(restaurant_id,invoice_id,request_id,amount,method,reference,actor_id) VALUES(tf.tenant(),p_invoice,p_request,p_amount,p_method,CASE WHEN p_method='CASH' THEN '' ELSE p_ref END,p_actor);
 paid:=paid+p_amount; IF paid=b.total THEN PERFORM tf.close_session(b.session_id); END IF;
 RETURN jsonb_build_object('paid',paid,'total',b.total,'settled',paid=b.total);
END $$;
CREATE FUNCTION tf.select_offer(p_table uuid,p_guest text,p_code text,p_offer uuid) RETURNS void LANGUAGE plpgsql AS $$
DECLARE sid uuid; d tf.offers%ROWTYPE; BEGIN
 PERFORM tf.lock_table(p_table);
 SELECT id INTO sid FROM tf.dining_sessions WHERE restaurant_id=tf.tenant() AND table_id=p_table AND guest_hash=p_guest AND status='OPEN';
 IF NOT FOUND OR EXISTS(SELECT 1 FROM tf.invoices WHERE restaurant_id=tf.tenant() AND session_id=sid) THEN RAISE EXCEPTION 'Order first; discounts lock at billing' USING ERRCODE='P0001'; END IF;
 IF p_code='' AND p_offer IS NULL THEN DELETE FROM tf.selections WHERE restaurant_id=tf.tenant() AND session_id=sid; RETURN; END IF;
 SELECT * INTO d FROM tf.offers WHERE restaurant_id=tf.tenant() AND active AND ((p_code<>'' AND code=p_code) OR (p_code='' AND code='' AND id=p_offer));
 IF NOT FOUND THEN RAISE EXCEPTION 'Offer unavailable' USING ERRCODE='P0001'; END IF;
 INSERT INTO tf.selections VALUES(tf.tenant(),sid,d.name,d.code,d.bps,d.min_paise) ON CONFLICT(restaurant_id,session_id) DO UPDATE SET name=excluded.name,code=excluded.code,bps=excluded.bps,min_paise=excluded.min_paise;
END $$;
COMMIT;
