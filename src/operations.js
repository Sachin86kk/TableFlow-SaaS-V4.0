import {service} from "./service.js";
import {tenantBatch} from "./tenant.js";
import {websiteProfile} from "./website.js";
const admin=a=>["OWNER","ADMIN"].includes(a.role),pos=a=>["OWNER","ADMIN","POS"].includes(a.role),wait=a=>["OWNER","ADMIN","WAITER","POS"].includes(a.role);
const integer=(n,min,max)=>Number.isSafeInteger(n)&&n>=min&&n<=max;
const str=(x,max)=>typeof x==="string"?x.trim().slice(0,max):"";
function checkItems(items,uuid,fail){if(!Array.isArray(items)||items.length<1||items.length>30||items.some(x=>!x||!uuid(x.id)||!integer(x.qty,1,50)||typeof(x.note??"")!=="string"||(x.note||"").length>300)||new Set(items.map(x=>x.id)).size!==items.length)fail(400,"Invalid cart");return items.map(x=>({id:x.id,qty:x.qty,note:x.note||""}))}
async function receipt(sql,tx,sid){const [b]=await tx(sql`SELECT i.*,coalesce((SELECT sum(amount) FROM tf.payments p WHERE p.restaurant_id=i.restaurant_id AND p.invoice_id=i.id),0) paid FROM tf.invoices i WHERE i.restaurant_id=tf.tenant() AND session_id=${sid}`);if(!b)return null;delete b.restaurant_id;b.rewarded=!!b.loyalty_hash;delete b.loyalty_hash;const items=await tx(sql`SELECT i.name,i.qty,i.price_paise,i.note FROM tf.order_items i JOIN tf.orders o ON o.restaurant_id=i.restaurant_id AND o.id=i.order_id WHERE o.restaurant_id=tf.tenant() AND o.session_id=${sid} AND o.status<>'CANCELLED' ORDER BY o.created_at,i.id`);const payments=await tx(sql`SELECT method,amount,reference,created_at FROM tf.payments WHERE restaurant_id=tf.tenant() AND invoice_id=${b.id} ORDER BY created_at`);return {...b,items,payments}}
const orderList=(sql,sid,day=null)=>sql`SELECT o.id,o.parent_id,o.session_id,o.source,o.status,o.total_paise,o.created_at,o.detached_at,o.cancelled_at,o.cancelled_by,o.cancel_reason,d.table_id,coalesce(t.original_label,t.label) label,coalesce((SELECT jsonb_agg(jsonb_build_object('id',i.id,'stage',i.stage,'started_at',i.started_at,'prep_minutes',m.prep_minutes,'name',i.name,'qty',i.qty,'price_paise',i.price_paise,'note',i.note) ORDER BY i.id) FROM tf.order_items i LEFT JOIN tf.menu m ON m.restaurant_id=i.restaurant_id AND m.id=i.menu_id WHERE i.restaurant_id=o.restaurant_id AND i.order_id=o.id),'[]'::jsonb) items FROM tf.orders o JOIN tf.dining_sessions d ON d.restaurant_id=o.restaurant_id AND d.id=o.session_id JOIN tf.dining_tables t ON t.restaurant_id=d.restaurant_id AND t.id=d.table_id WHERE o.restaurant_id=tf.tenant() AND (${sid}::uuid IS NULL OR o.session_id=${sid}::uuid) AND CASE WHEN ${day}::date IS NULL THEN (${sid}::uuid IS NOT NULL OR d.status='OPEN' OR (o.detached_at IS NOT NULL AND o.status NOT IN ('SERVED','CANCELLED')))
 ELSE ((SELECT root.created_at FROM tf.orders root WHERE root.restaurant_id=o.restaurant_id AND root.id=coalesce(o.parent_id,o.id)) AT TIME ZONE 'Asia/Kolkata')::date=${day}::date END ORDER BY o.created_at,(o.parent_id IS NOT NULL),o.id`;
const guestCookie=(table,t)=>"__Host-tf_guest_"+table+"="+t+"; Path=/; Secure; HttpOnly; SameSite=Strict; Max-Age=2592000";
export async function guestOperations({sql,r,p,m,json,fail,readBody,limit,uuid,digest,randomToken,env,ctx,publish}){
const match=p.match(/^\/api\/guest\/([a-f0-9]{64})(?:\/(order|cancel|call|offer|reset|cart|loyalty))?$/);if(!match)fail(404,"Table not found");const [,qr,action]=match;
const [d]=await sql`SELECT q.restaurant_id,q.table_id,r.name,r.slug,r.website,r.cover_id,r.logo_id,r.state,r.trial_until,r.paid_until,r.tax_bps FROM tf.qr_directory q JOIN tf.restaurants r ON r.id=q.restaurant_id WHERE q.token=${qr}`;
const slug=new URL(r.url).searchParams.get("slug");
if(!d||(slug!==null&&slug!==d.slug))fail(404,"Table not found");
if(d.state==="SUSPENDED"||(d.state==="TRIAL"&&new Date(d.trial_until)<=new Date())||(d.state==="ACTIVE"&&d.paid_until&&new Date(d.paid_until)<=new Date()))fail(403,"Restaurant unavailable");
const tx=async query=>(await tenantBatch(sql,d.restaurant_id,query))[1];
const cookies=(r.headers.get("Cookie")||"").split(/;\s*/);
const readToken=name=>cookies.find(c=>c.startsWith(name+"="))?.slice(name.length+1);
let token=readToken("__Host-tf_guest_"+d.table_id)??readToken("__Host-tf_guest");
if(!/^[a-f0-9]{64}$/.test(token||""))token=null;
const newToken=!token;if(!token)token=randomToken();const h=await digest(token);
const sessionQuery=sql`SELECT t.label,t.enabled,s.id,s.status,(t.cart_until>now() AND t.cart_guest_hash<>${h}) AS held,EXISTS(SELECT 1 FROM tf.dining_sessions x WHERE x.restaurant_id=t.restaurant_id AND x.table_id=t.id AND x.status='OPEN') busy
 FROM tf.dining_tables t LEFT JOIN tf.dining_sessions s ON s.restaurant_id=t.restaurant_id AND s.table_id=t.id AND s.guest_hash=${h}
 AND (s.status='OPEN' OR s.closed_at>now()-interval '30 days') WHERE t.restaurant_id=tf.tenant() AND t.id=${d.table_id} AND t.archived_at IS NULL AND t.qr_token=${qr}`;
if(m==="GET"&&!action){
 const [,[table],dishes,offers]=await tenantBatch(sql,d.restaurant_id,sessionQuery,
  sql`SELECT id,name,price_paise,stock,prep_minutes,photo_id,spice FROM tf.menu WHERE restaurant_id=tf.tenant() AND available AND (stock IS NULL OR stock>0) ORDER BY name LIMIT 500`,
  sql`SELECT id,name,bps,min_paise,fixed_paise,cap_paise FROM tf.offers WHERE restaurant_id=tf.tenant() AND active AND code='' ORDER BY name LIMIT 100`
 );
 if(!table)fail(404,"QR retired. Ask staff for the current table QR.");
 if(!table.enabled)fail(403,"Table disabled. Please ask your waiter.");
 if((table.busy||table.held)&&!table.id)fail(423,"This table is already booked by another guest");
 const [orders,bill,[offer],extras]=table.id?await Promise.all([tx(orderList(sql,table.id)),receipt(sql,tx,table.id),
  tx(sql`SELECT name,code,bps,min_paise,fixed_paise,cap_paise FROM tf.selections WHERE restaurant_id=tf.tenant() AND session_id=${table.id}`),tx(sql`SELECT name,qty,note FROM tf.extras WHERE restaurant_id=tf.tenant() AND session_id=${table.id} AND status='PENDING'`)]):[[],null,[],[]];
 const menu=!table.id||table.status==="OPEN"&&!bill?dishes:[];
 return json({restaurant:d.name,restaurant_id:d.restaurant_id,slug:d.slug,website:websiteProfile(d.website||{},fail),cover_id:d.cover_id,logo_id:d.logo_id,table:table.label,status:table.status||"NEW",tax_bps:d.tax_bps,orders,extras,menu,offers,offer:offer||null,bill},200,newToken?{"Set-Cookie":guestCookie(d.table_id,token)}:{});
}
const [table]=await tx(sessionQuery);
if(!table)fail(404,"QR retired. Ask staff for the current table QR.");
 if(!table.enabled)fail(403,"Table disabled. Please ask your waiter.");
const s=table.id?table:null;
if(!s&&(table.busy||table.held))fail(423,"This table is already booked by another guest");
if(m!=="POST")fail(405,"Method not allowed");await limit(sql,r,"guest-"+qr.slice(0,16),120);if(action==="reset"){if(s?.status==="OPEN")fail(409,"Current dining session is open");return json({ok:true},200,{"Set-Cookie":guestCookie(d.table_id,randomToken())})}if(newToken)fail(403,"Open the menu first");const b=await readBody(r);
// Serialize cart changes and checkout on the same row as tf.place_order.
const lockedTransaction=async(...queries)=>tenantBatch(sql,d.restaurant_id,
  sql`SELECT tf.lock_table(${d.table_id})`,...queries
);
const release=sql`UPDATE tf.dining_tables SET cart_guest_hash=NULL,cart_until=NULL
  WHERE restaurant_id=tf.tenant() AND id=${d.table_id} AND cart_guest_hash=${h}`;
if(action==="loyalty"){
  if(s?.status!=="CLOSED")fail(409,"Pay the full bill first");
  const code=str(b.code,65)||randomToken();
  if(!/^[a-f0-9]{64}$/.test(code))fail(400,"Invalid loyalty code");
  const key=await digest(code);
  const [,,[row],[summary]]=await lockedTransaction(
    sql`UPDATE tf.invoices i SET loyalty_hash=${key} WHERE restaurant_id=tf.tenant() AND session_id=${s.id}
      AND loyalty_hash IS NULL AND total=coalesce((SELECT sum(amount) FROM tf.payments p WHERE p.restaurant_id=i.restaurant_id AND p.invoice_id=i.id),0)
      RETURNING (subtotal-offer_discount-extra_discount)/10000 earned`,
    sql`SELECT sum((subtotal-offer_discount-extra_discount)/10000) points FROM tf.invoices WHERE restaurant_id=tf.tenant() AND loyalty_hash=${key}`);
  if(!row)fail(409,"Bill unpaid or points already credited");
  return json({code,earned:row.earned,points:summary.points});
}
if(action==="cart"){
  if(b.release===true){
    await lockedTransaction(release);
    return json({ok:true});
  }
  if(!uuid(b.id))fail(400,"Choose a dish");
  if(s&&s.status!=="OPEN")fail(409,"Dining session ended");
  const [,,[available],[claim]]=await lockedTransaction(
    sql`SELECT id FROM tf.menu WHERE restaurant_id=tf.tenant() AND id=${b.id} AND available AND (stock IS NULL OR stock>0)`,
    sql`UPDATE tf.dining_tables t SET cart_guest_hash=${h},cart_until=now()+interval '10 minutes'
      WHERE t.restaurant_id=tf.tenant() AND t.id=${d.table_id} AND t.enabled AND t.archived_at IS NULL AND t.qr_token=${qr} AND (cart_until IS NULL OR cart_until<=now() OR cart_guest_hash=${h})
        AND EXISTS(SELECT 1 FROM tf.menu WHERE restaurant_id=tf.tenant() AND id=${b.id} AND available AND (stock IS NULL OR stock>0))
        AND NOT EXISTS(SELECT 1 FROM tf.dining_sessions x WHERE x.restaurant_id=t.restaurant_id AND x.table_id=t.id AND (x.status='OPEN' OR x.guest_hash=${h}))
      RETURNING id`
  );
  if(!available)fail(409,"Dish unavailable");
  if(!claim&&s?.status!=="OPEN")fail(423,"Table already booked");
  return json({ok:true});
}
if(action==="order"){
  if(!uuid(b.request_id))fail(400,"Invalid request ID");
  const items=checkItems(b.items,uuid,fail);
  const [,,[row]]=await lockedTransaction(
    sql`SELECT tf.place_order(${d.table_id},${h},NULL,${b.request_id},${JSON.stringify(items)}::jsonb,'CUSTOMER') id
      FROM tf.dining_tables WHERE restaurant_id=tf.tenant() AND id=${d.table_id} AND enabled AND archived_at IS NULL AND qr_token=${qr} AND (cart_until IS NULL OR cart_until<=now() OR cart_guest_hash=${h})`,
    release
  );
  if(!row)fail(423,"Table already booked");
  ctx?.waitUntil(publish(env,d.restaurant_id));return json(row,201)
}
if(!s)fail(403,"Place an order first");
if(action==="cancel"){if(!uuid(b.id))fail(400,"Invalid order");await tx(sql`SELECT tf.set_order_state(${b.id},'RECEIVED','CANCELLED',${h})`);ctx?.waitUntil(publish(env,d.restaurant_id));return json({ok:true})}
if(action==="offer"){if(b.id!=null&&!uuid(b.id))fail(400,"Invalid offer");const code=str(b.code,40).toUpperCase();await tx(sql`SELECT tf.select_offer(${d.table_id},${h},${code},${b.id||null})`);ctx?.waitUntil(publish(env,d.restaurant_id));return json({ok:true})}
if(action==="call"){if(!["WAITER","BILL"].includes(b.kind))fail(400,"Invalid call");if(s.status!=="OPEN")fail(409,"Session closed");await tx(sql`INSERT INTO tf.calls(restaurant_id,session_id,kind) SELECT tf.tenant(),id,${b.kind} FROM tf.dining_sessions WHERE restaurant_id=tf.tenant() AND id=${s.id} AND status='OPEN' ON CONFLICT DO NOTHING`);ctx?.waitUntil(publish(env,d.restaurant_id));return json({ok:true})}fail(404,"Not found")}
export async function operations({sql,r,p,m,a,json,fail,readBody,uuid,tenantQuery}){const tx=q=>tenantQuery(sql,a,q);const permit=v=>{if(!v)fail(403,"Access denied")};const idCheck=id=>{if(!uuid(id))fail(400,"Invalid identifier")};
if(!a.restaurant_id)fail(403,"Restaurant access required");
const result=await service({sql,r,p,m,a,readBody,json,fail,tx,permit,idCheck,admin:admin(a),kitchen:admin(a)||a.role==="KITCHEN",pos:pos(a),wait:wait(a)});
if(result)return result;
if(p==="/api/overview"&&m==="GET"){
  permit(admin(a));
  const [,tables,[stats]]=await tenantBatch(sql,a.restaurant_id,
    sql`SELECT t.enabled,t.seats,t.branch,t.cart_until>now() cart_held,t.label,s.id session_id,coalesce(sum(o.total_paise) FILTER(WHERE o.status<>'CANCELLED'),0) subtotal
      FROM tf.dining_tables t LEFT JOIN tf.dining_sessions s ON s.restaurant_id=t.restaurant_id AND s.table_id=t.id AND s.status='OPEN'
      LEFT JOIN tf.orders o ON o.restaurant_id=s.restaurant_id AND o.session_id=s.id WHERE t.restaurant_id=tf.tenant() AND t.archived_at IS NULL GROUP BY t.restaurant_id,t.id,s.id ORDER BY t.label`,
    sql`SELECT (SELECT count(*) FROM tf.calls WHERE restaurant_id=tf.tenant() AND status='OPEN') calls,
      (SELECT count(*) FROM tf.menu WHERE restaurant_id=tf.tenant() AND stock<=5) low,
      (SELECT count(*) FROM tf.orders o JOIN tf.dining_sessions d ON d.restaurant_id=o.restaurant_id AND d.id=o.session_id
       WHERE d.restaurant_id=tf.tenant() AND (d.status='OPEN' OR o.detached_at IS NOT NULL) AND o.status NOT IN ('CANCELLED','SERVED')) active,
      (SELECT count(*) FROM tf.web_orders WHERE restaurant_id=tf.tenant() AND status NOT IN ('CANCELLED','COMPLETED')) online`
  );
  return json({tables,stats});
}
if(p==="/api/tables"&&m==="GET"){permit(wait(a));return json(await tx(sql`SELECT t.id,t.label,t.branch,t.seats,t.enabled,CASE WHEN ${admin(a)} THEN t.qr_token END qr_token,
 coalesce((SELECT jsonb_agg(jsonb_build_object('id',x.id,'name',x.name,'qty',x.qty,'note',x.note)) FROM tf.extras x WHERE x.restaurant_id=t.restaurant_id AND x.session_id=s.id AND x.status='PENDING'),'[]'::jsonb) extras,t.cart_until>now() cart_held,s.id session_id,i.id invoice_id,coalesce((SELECT sum(total_paise) FROM tf.orders o WHERE o.restaurant_id=s.restaurant_id AND o.session_id=s.id AND o.status<>'CANCELLED'),0) subtotal,coalesce((SELECT sum(amount) FROM tf.payments p WHERE p.restaurant_id=i.restaurant_id AND p.invoice_id=i.id),0) paid,i.total FROM tf.dining_tables t LEFT JOIN tf.dining_sessions s ON s.restaurant_id=t.restaurant_id AND s.table_id=t.id AND s.status='OPEN' LEFT JOIN tf.invoices i ON i.restaurant_id=s.restaurant_id AND i.session_id=s.id WHERE t.restaurant_id=tf.tenant() AND t.archived_at IS NULL AND (t.enabled OR ${admin(a)}) ORDER BY t.branch,t.label LIMIT 200`))}
if(p==="/api/tables"&&m==="POST"){permit(admin(a));const b=await readBody(r),label=str(b.label,60);if(!label)fail(400,"Table name required");const qr=Array.from(crypto.getRandomValues(new Uint8Array(32)),n=>n.toString(16).padStart(2,"0")).join("");const [row]=await tx(sql`SELECT tf.create_table(${crypto.randomUUID()},${label},${qr}) id`);return json({...row,qr_token:qr},201)}
if(p==="/api/orders"&&m==="GET"){
 const day=new URL(r.url).searchParams.get("date");
 if(day!==null){permit(admin(a));if(!/^\d{4}-\d{2}-\d{2}$/.test(day)||!Number.isFinite(Date.parse(day)))fail(400,"Invalid date")}
 return json(await tx(orderList(sql,null,day)));
}
if(p==="/api/orders"&&m==="PATCH"){const b=await readBody(r);idCheck(b.id);const kitchen=["OWNER","ADMIN","KITCHEN"].includes(a.role);permit((b.next==="SERVED"&&wait(a))||(["PREPARING","READY","CANCELLED"].includes(b.next)&&kitchen));await tenantBatch(sql,a.restaurant_id,sql`SELECT tf.set_order_state(${b.id},${b.expected},${b.next})`,
 sql`UPDATE tf.orders SET cancel_reason=${str(b.reason,160)},cancelled_by=${a.role} WHERE restaurant_id=tf.tenant() AND id=${b.id} AND ${b.next}='CANCELLED'`);return json({ok:true})}
if(p==="/api/suborders"&&m==="POST"){permit(wait(a));const b=await readBody(r);idCheck(b.table_id);idCheck(b.session_id);idCheck(b.request_id);const items=checkItems(b.items,uuid,fail);const [row]=await tx(sql`SELECT tf.place_order(${b.table_id},NULL,${b.session_id},${b.request_id},${JSON.stringify(items)}::jsonb,'WAITER') id`);return json(row,201)}
if(p==="/api/inventory"&&m==="GET"){permit(admin(a));return json(await tx(sql`SELECT id,name,price_paise,available,stock,prep_minutes FROM tf.menu WHERE restaurant_id=tf.tenant() ORDER BY name LIMIT 500`))}
if(p==="/api/inventory"&&m==="PATCH"){permit(admin(a));const b=await readBody(r);idCheck(b.id);if(!integer(b.stock,0,1000000)&&b.stock!==null)fail(400,"Invalid stock");if(!integer(b.price_paise,0,10000000)||!integer(b.prep_minutes,1,180))fail(400,"Invalid price or prep time");const rows=await tx(sql`UPDATE tf.menu SET stock=${b.stock},price_paise=${b.price_paise},prep_minutes=${b.prep_minutes} WHERE restaurant_id=tf.tenant() AND id=${b.id} RETURNING id`);if(!rows.length)fail(404,"Item not found");return json({ok:true})}
if(p==="/api/calls"&&m==="GET"){permit(wait(a));return json(await tx(sql`SELECT c.id,c.kind,c.created_at,t.label FROM tf.calls c JOIN tf.dining_sessions s ON s.restaurant_id=c.restaurant_id AND s.id=c.session_id JOIN tf.dining_tables t ON t.restaurant_id=s.restaurant_id AND t.id=s.table_id WHERE c.restaurant_id=tf.tenant() AND c.status='OPEN' ORDER BY c.created_at LIMIT 200`))}
if(p==="/api/calls"&&m==="PATCH"){permit(wait(a));const b=await readBody(r);idCheck(b.id);await tx(sql`UPDATE tf.calls SET status='DONE' WHERE restaurant_id=tf.tenant() AND id=${b.id}`);return json({ok:true})}
if(p==="/api/settings"&&m==="GET"){permit(admin(a));const [v]=await sql`SELECT tax_bps,gstin,upi_id FROM tf.restaurants WHERE id=${a.restaurant_id}`;return json(v)}
if(p==="/api/settings"&&m==="PATCH"){permit(admin(a));const b=await readBody(r);if(!integer(b.tax_bps,0,2800))fail(400,"Invalid tax rate");const gst=str(b.gstin,15).toUpperCase(),upi=str(b.upi_id,100);if(gst&&!/^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][0-9A-Z]Z[0-9A-Z]$/.test(gst))fail(400,"Invalid GSTIN format");if(upi&&!/^[\w.-]+@[\w.-]+$/.test(upi))fail(400,"Invalid UPI ID");await sql`UPDATE tf.restaurants SET tax_bps=${b.tax_bps},gstin=${gst},upi_id=${upi} WHERE id=${a.restaurant_id}`;return json({ok:true})}
if(p==="/api/offers"&&m==="GET"){permit(admin(a));return json(await tx(sql`SELECT id,name,code,bps,min_paise,fixed_paise,cap_paise,active FROM tf.offers WHERE restaurant_id=tf.tenant() ORDER BY name LIMIT 200`))}
if(p==="/api/offers"&&["POST","PATCH"].includes(m)){permit(admin(a));const b=await readBody(r),name=str(b.name,100),code=str(b.code,40).toUpperCase();if(!name||!integer(b.bps,1,10000)||!integer(b.min_paise,0,100000000)||typeof b.active!=="boolean"||(code&&!/^[A-Z0-9_-]{3,40}$/.test(code)))fail(400,"Invalid offer");if([b.fixed,b.cap].some(n=>n!=null&&!integer(n,1,100000000)))fail(400,"Invalid discount amount");if(m==="PATCH")idCheck(b.id);const id=b.id||crypto.randomUUID();const rows=m==="POST"?await tx(sql`INSERT INTO tf.offers(restaurant_id,id,name,code,bps,min_paise,active,fixed_paise,cap_paise) VALUES(tf.tenant(),${id},${name},${code},${b.bps},${b.min_paise},${b.active},${b.fixed??null},${b.cap??null}) RETURNING id`):await tx(sql`UPDATE tf.offers SET name=${name},code=${code},bps=${b.bps},min_paise=${b.min_paise},fixed_paise=${b.fixed??null},cap_paise=${b.cap??null},active=${b.active} WHERE restaurant_id=tf.tenant() AND id=${id} RETURNING id`);if(!rows.length)fail(404,"Offer not found");return json({id})}
if(p==="/api/bill"&&m==="GET"){permit(pos(a));const sid=new URL(r.url).searchParams.get("session");idCheck(sid);const b=await receipt(sql,tx,sid);if(b)return json(b);const [q]=await tx(sql`SELECT s.id,s.table_id,coalesce((SELECT sum(total_paise) FROM tf.orders WHERE restaurant_id=tf.tenant() AND session_id=s.id AND status<>'CANCELLED'),0) subtotal,d.name offer_name,d.code voucher_code,d.bps,d.min_paise,d.fixed_paise,d.cap_paise,r.tax_bps FROM tf.dining_sessions s JOIN tf.restaurants r ON r.id=s.restaurant_id LEFT JOIN tf.selections d ON d.restaurant_id=s.restaurant_id AND d.session_id=s.id WHERE s.restaurant_id=tf.tenant() AND s.id=${sid}`);if(!q)fail(404,"Session not found");return json({...q,preview:true})}
if(p==="/api/bill"&&m==="POST"){permit(pos(a));const b=await readBody(r);idCheck(b.table_id);idCheck(b.session_id);if(!integer(b.extra_bps,0,9999)||!integer(b.expected_subtotal,0,1000000000000))fail(400,"Invalid invoice");const [row]=await tx(sql`SELECT tf.bill(${b.table_id},${b.session_id},${b.extra_bps},${b.expected_subtotal}) id`);return json(row,201)}
if(p==="/api/payments"&&m==="POST"){permit(pos(a));const b=await readBody(r);idCheck(b.invoice_id);idCheck(b.request_id);if(!integer(b.amount,1,1000000000000)||!["CASH","UPI","CARD"].includes(b.method)||b.confirmed!==true)fail(400,"Confirm received payment");const [row]=await tx(sql`SELECT tf.collect(${b.invoice_id},${b.request_id},${b.amount},${b.method},${str(b.reference,120)},${a.id}) result`);return json(row.result)}
if(p==="/api/report"&&m==="GET"){permit(admin(a));const day=new URL(r.url).searchParams.get("date");if(!/^\d{4}-\d{2}-\d{2}$/.test(day||"")||!Number.isFinite(Date.parse(day)))fail(400,"Invalid date");const [summary]=await tx(sql`SELECT (SELECT count(*) FROM tf.orders WHERE restaurant_id=tf.tenant() AND (created_at AT TIME ZONE 'Asia/Kolkata')::date=${day}::date) orders,(SELECT coalesce(sum(total_paise),0) FROM tf.orders WHERE restaurant_id=tf.tenant() AND status<>'CANCELLED' AND (created_at AT TIME ZONE 'Asia/Kolkata')::date=${day}::date) order_value,(SELECT coalesce(sum(amount),0) FROM tf.payments WHERE restaurant_id=tf.tenant() AND (created_at AT TIME ZONE 'Asia/Kolkata')::date=${day}::date) collected,
 (SELECT coalesce(sum(total),0) FROM tf.web_orders WHERE restaurant_id=tf.tenant() AND (completed_at AT TIME ZONE 'Asia/Kolkata')::date=${day}::date) online_collected,
 (SELECT coalesce(sum(total),0) FROM tf.web_orders WHERE restaurant_id=tf.tenant() AND status<>'CANCELLED' AND (created_at AT TIME ZONE 'Asia/Kolkata')::date=${day}::date) online_value`);const payments=await tx(sql`SELECT method,sum(amount) amount,count(*) count FROM tf.payments WHERE restaurant_id=tf.tenant() AND (created_at AT TIME ZONE 'Asia/Kolkata')::date=${day}::date GROUP BY method`);const orders=await tx(sql`SELECT o.id,o.parent_id,o.status,o.total_paise,o.created_at,coalesce(t.original_label,t.label) label FROM tf.orders o JOIN tf.dining_sessions s ON s.restaurant_id=o.restaurant_id AND s.id=o.session_id JOIN tf.dining_tables t ON t.restaurant_id=s.restaurant_id AND t.id=s.table_id WHERE o.restaurant_id=tf.tenant() AND (o.created_at AT TIME ZONE 'Asia/Kolkata')::date=${day}::date
 UNION ALL SELECT id,NULL::uuid,status,total,created_at,fulfillment FROM tf.web_orders
 WHERE restaurant_id=tf.tenant() AND (created_at AT TIME ZONE 'Asia/Kolkata')::date=${day}::date ORDER BY created_at`);return json({date:day,...summary,payments,orders,truncated:false})}
if(p==="/api/staff"&&m==="GET"){permit(a.role==="OWNER");return json(await sql`SELECT id,email,role,active,(mfa_cipher IS NOT NULL) enrolled FROM tf.accounts WHERE restaurant_id=${a.restaurant_id} ORDER BY email LIMIT 200`)}
if(p==="/api/staff"&&m==="PATCH"){permit(a.role==="OWNER");const b=await readBody(r);idCheck(b.id);if(typeof b.active!=="boolean")fail(400,"Invalid status");const [rows]=await sql.transaction([sql`UPDATE tf.accounts SET active=${b.active} WHERE restaurant_id=${a.restaurant_id} AND id=${b.id} AND role<>'OWNER' RETURNING id`,sql`DELETE FROM tf.sessions WHERE account_id IN (SELECT id FROM tf.accounts WHERE restaurant_id=${a.restaurant_id} AND id=${b.id} AND role<>'OWNER' AND NOT active)`]);if(!rows.length)fail(404,"Staff not found");return json({ok:true})}
return null}
