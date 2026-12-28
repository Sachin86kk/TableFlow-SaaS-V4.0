import {tenantBatch} from "./tenant.js";
import {randomToken} from "./security.js";

const text=(v,len)=>typeof v==="string"?v.trim().slice(0,len):"";
const number=(n,min,max)=>Number.isSafeInteger(n)&&n>=min&&n<=max;
const quantity=n=>Number.isFinite(n)&&n>0&&n<=1000000&&Math.abs(n*1000-Math.round(n*1000))<1e-6;

export async function service({sql,r,p,m,a,readBody,json,fail,tx,permit,idCheck,admin,kitchen,wait,pos}){
 const batch=(...queries)=>tenantBatch(sql,a.restaurant_id,...queries);
 if(p==="/api/tables"&&["DELETE","PATCH"].includes(m)){
   permit(admin);
   const b=await readBody(r);idCheck(b.id);
   const op=m==="DELETE"?"archive":b.action;
   if(!["edit","disable","enable","rotate","archive"].includes(op))fail(400,"Choose a table action");
   const label=text(b.label,60),branch=text(b.branch,50)||"Main";
   if(op==="edit"&&(!label||!number(b.seats,1,200)))fail(400,"Enter a table label and 1–200 seats");
   const token=randomToken();
   const [,,rows]=await batch(sql`SELECT tf.lock_table(${b.id})`,
     sql`UPDATE tf.dining_tables t SET
      label=CASE ${op} WHEN 'archive' THEN 'Archived-'||id::text WHEN 'edit' THEN ${label} ELSE label END,
      branch=CASE WHEN ${op}='edit' THEN ${branch} ELSE branch END,
      seats=CASE WHEN ${op}='edit' THEN ${b.seats||4}::int ELSE seats END,
      enabled=CASE ${op} WHEN 'enable' THEN true WHEN 'disable' THEN false WHEN 'archive' THEN false ELSE enabled END,
      original_label=CASE WHEN ${op}='archive' THEN label ELSE original_label END,
      archived_at=CASE WHEN ${op}='archive' THEN now() ELSE NULL END,
      qr_token=CASE WHEN ${op}='rotate' THEN ${token} ELSE qr_token END
      WHERE t.restaurant_id=tf.tenant() AND t.id=${b.id} AND archived_at IS NULL
       AND (cart_until IS NULL OR cart_until<=now()) AND NOT EXISTS(
        SELECT 1 FROM tf.dining_sessions s WHERE s.restaurant_id=t.restaurant_id AND s.table_id=t.id AND s.status='OPEN')
      RETURNING id`,
     sql`INSERT INTO tf.qr_directory(token,restaurant_id,table_id)
         SELECT qr_token,restaurant_id,id FROM tf.dining_tables WHERE restaurant_id=tf.tenant() AND id=${b.id} AND qr_token=${token}`);
   if(!rows.length)fail(409,"Table is busy or has been removed. Finish the cart or dining session first.");
   return json({ok:true});
 }
 if(p==="/api/release"&&m==="POST"){
   permit(pos);
   const b=await readBody(r);idCheck(b.table_id);idCheck(b.session_id);
   const reason=text(b.reason,200);
   if(b.confirmed!==true||typeof b.override!=="boolean"||(b.override&&(!admin||!reason)))fail(400,"Confirm the release and give an override reason");
   const [row]=await tx(sql`SELECT tf.release_dining(${b.table_id},${b.session_id},${b.override},${reason},${a.id}) invoice`);
   return json(row);
 }
 if(p==="/api/items"&&m==="PATCH"){
   permit(kitchen);const b=await readBody(r);idCheck(b.order);idCheck(b.id);
   if(!["PREPARING","READY"].includes(b.next))fail(400,"Unknown preparation stage");
   await tx(sql`SELECT tf.advance_item(${b.order},${b.id},${b.next})`);return json({ok:true});
 }
 if(p==="/api/extras"&&m==="POST"){
   permit(wait);const b=await readBody(r);[b.id,b.table_id,b.session_id].forEach(idCheck);
   const name=text(b.name,100);
   if((name&&!number(b.qty,1,50))||(b.price!=null&&!number(b.price,0,10000000)))fail(400,"Check quantity and price");
   await tx(sql`SELECT tf.waiter_extra(${b.table_id},${b.session_id},${b.id},${name},${b.qty||1},${text(b.note,300)},${b.price??null},${b.cancel===true})`);
   return json({ok:true});
 }
 if(p==="/api/table-offer"&&m==="POST"){
   permit(pos);const b=await readBody(r);idCheck(b.session);if(b.offer)idCheck(b.offer);
   const rows=await tx(sql`SELECT tf.select_offer(table_id,guest_hash,'',${b.offer||null}) FROM tf.dining_sessions WHERE restaurant_id=tf.tenant() AND id=${b.session} AND status='OPEN'`);
   if(!rows.length)fail(409,"Session ended");return json({ok:true});
 }
 if(p==="/api/ledger"&&m==="GET"){
   permit(pos);const day=new URL(r.url).searchParams.get("date");
   if(!/^\d{4}-\d{2}-\d{2}$/.test(day)||!Number.isFinite(Date.parse(day)))fail(400,"Invalid date");
   const [,bills,payments]=await batch(
    sql`SELECT i.id,i.session_id,i.total,i.tax,i.offer_discount+i.extra_discount discount,i.created_at,
      coalesce(t.original_label,t.label) label,
      coalesce((SELECT sum(p.amount) FROM tf.payments p WHERE p.restaurant_id=i.restaurant_id AND p.invoice_id=i.id AND (p.created_at AT TIME ZONE 'Asia/Kolkata')::date<=${day}::date),0) paid
      FROM tf.invoices i JOIN tf.dining_sessions s ON s.restaurant_id=i.restaurant_id AND s.id=i.session_id
      JOIN tf.dining_tables t ON t.restaurant_id=s.restaurant_id AND t.id=s.table_id
      WHERE i.restaurant_id=tf.tenant() AND (i.created_at AT TIME ZONE 'Asia/Kolkata')::date<=${day}::date AND
       ((i.created_at AT TIME ZONE 'Asia/Kolkata')::date=${day}::date OR
         EXISTS(SELECT 1 FROM tf.payments p WHERE p.restaurant_id=i.restaurant_id AND p.invoice_id=i.id AND (p.created_at AT TIME ZONE 'Asia/Kolkata')::date=${day}::date)
         OR i.total>coalesce((SELECT sum(p.amount) FROM tf.payments p WHERE p.restaurant_id=i.restaurant_id AND p.invoice_id=i.id AND (p.created_at AT TIME ZONE 'Asia/Kolkata')::date<=${day}::date),0))
       ORDER BY i.created_at DESC`,
    sql`SELECT invoice_id,amount,method,reference,created_at FROM tf.payments WHERE restaurant_id=tf.tenant() AND (created_at AT TIME ZONE 'Asia/Kolkata')::date=${day}::date ORDER BY created_at`);
   return json({bills,payments});
 }
 if(p==="/api/supplies"){
   permit(admin);
   if(m==="GET"){
     const [,ingredients,recipes,purchases,demand]=await batch(
      sql`SELECT id,name,unit,stock,minimum FROM tf.ingredients WHERE restaurant_id=tf.tenant() ORDER BY name`,
      sql`SELECT menu_id,ingredient_id,quantity FROM tf.recipes WHERE restaurant_id=tf.tenant()`,
      sql`SELECT supplier,ingredient_id,quantity,cost,created_at FROM tf.purchases WHERE restaurant_id=tf.tenant() ORDER BY created_at DESC LIMIT 100`,
      sql`SELECT m.id,coalesce(sum(i.qty) FILTER(WHERE o.status<>'CANCELLED' AND o.created_at>now()-interval '7 days'),0) sold
        FROM tf.menu m LEFT JOIN tf.order_items i ON i.restaurant_id=m.restaurant_id AND i.menu_id=m.id
        LEFT JOIN tf.orders o ON o.restaurant_id=i.restaurant_id AND o.id=i.order_id WHERE m.restaurant_id=tf.tenant() GROUP BY m.id`);
     return json({ingredients,recipes,purchases,demand});
   }
   if(m!=="POST")fail(405,"Method not allowed");
   const b=await readBody(r);
   if(b.action==="add"){
     if(!text(b.name,80)||!text(b.unit,20)||![b.stock,b.minimum].every(n=>n===0||quantity(n)))fail(400,"Check ingredient, unit and amount");
     const [row]=await tx(sql`INSERT INTO tf.ingredients(restaurant_id,name,unit,stock,minimum) VALUES(tf.tenant(),${text(b.name,80)},${text(b.unit,20)},${b.stock},${b.minimum}) RETURNING id`);return json(row);
   }
   idCheck(b.ingredient);
   if(b.action==="purchase"){
     idCheck(b.id);
     if(!quantity(b.qty)||!number(b.cost,0,1000000000)||!text(b.supplier,100))fail(400,"Check supplier, quantity and cost");
     const rows=await tx(sql`WITH purchase AS (INSERT INTO tf.purchases(restaurant_id,id,supplier,ingredient_id,quantity,cost)
       SELECT tf.tenant(),${b.id},${text(b.supplier,100)},id,${b.qty},${b.cost} FROM tf.ingredients WHERE restaurant_id=tf.tenant() AND id=${b.ingredient}
       ON CONFLICT DO NOTHING RETURNING *)
       UPDATE tf.ingredients i SET stock=i.stock+p.quantity FROM purchase p WHERE i.restaurant_id=p.restaurant_id AND i.id=p.ingredient_id RETURNING i.id`);
     if(!rows.length)fail(409,"Purchase already recorded or ingredient missing");
   }else if(b.action==="recipe"){
     idCheck(b.menu);
     if(b.qty===0)await tx(sql`DELETE FROM tf.recipes WHERE restaurant_id=tf.tenant() AND menu_id=${b.menu} AND ingredient_id=${b.ingredient}`);
     else{
       if(!quantity(b.qty))fail(400,"Check recipe quantity");
       const rows=await tx(sql`INSERT INTO tf.recipes SELECT tf.tenant(),m.id,i.id,${b.qty} FROM tf.menu m JOIN tf.ingredients i ON i.restaurant_id=m.restaurant_id
        WHERE m.restaurant_id=tf.tenant() AND m.id=${b.menu} AND i.id=${b.ingredient}
        ON CONFLICT(restaurant_id,menu_id,ingredient_id) DO UPDATE SET quantity=excluded.quantity RETURNING menu_id`);
       if(!rows.length)fail(404,"Unknown dish or ingredient");
     }
   }else fail(400,"Unknown operation");
   return json({ok:true});
 }
 return null;
}
