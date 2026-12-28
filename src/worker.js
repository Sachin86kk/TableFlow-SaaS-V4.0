import {tenantBatch} from "./tenant.js";
import {media,store,onlineOrders} from "./store.js";
import {websiteProfile,siteSettings} from "./website.js";
import {restaurantLogin,enrollment} from "./restaurant-auth.js";
import {platformSetup} from "./platform-setup.js";
import {portalScope,roleAllowed} from "./portal.js";
import {verifyMfa} from "./mfa.js";
import {TenantUpdates,connect,publish} from "./realtime.js";
import {subscriptionRoutes,webhook} from "./subscriptions.js";
export {TenantUpdates};
import {operations,guestOperations} from "./operations.js";
import {neon} from "@neondatabase/serverless";
import {randomToken,digest,verifyPassword,validPassword,validEmail,validSlug,can,cookieToken,sessionCookie,sameOrigin} from "./security.js";
class HttpError extends Error{constructor(status,message){super(message);this.status=status}}
const fail=(status,message)=>{throw new HttpError(status,message)};
const headers={"Content-Type":"application/json; charset=utf-8","Cache-Control":"no-store","X-Content-Type-Options":"nosniff","Referrer-Policy":"no-referrer","X-Frame-Options":"DENY","Content-Security-Policy":"default-src 'none'; frame-ancestors 'none'","Strict-Transport-Security":"max-age=31536000"};
const json=(body,status=200,extra={})=>new Response(JSON.stringify(body),{status,headers:{...headers,...extra}});
async function readBody(r,max=16384){if(!r.headers.get("Content-Type")?.startsWith("application/json"))fail(415,"JSON required");const reader=r.body?.getReader();if(!reader)fail(400,"Body required");let chunks=[],size=0;while(true){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>max){await reader.cancel();fail(413,"Request too large")}chunks.push(value)}const buf=new Uint8Array(size);let offset=0;for(const c of chunks){buf.set(c,offset);offset+=c.length}try{const v=JSON.parse(new TextDecoder().decode(buf));if(!v||Array.isArray(v)||typeof v!=="object")fail(400,"JSON object required");return v}catch{fail(400,"Invalid JSON")}}
async function limit(sql,request,action,max){const ip=request.headers.get("CF-Connecting-IP")||"unknown";const slot=Math.floor(Date.now()/600000);const bucket=await digest(action+":"+ip+":"+slot);const [row]=await sql`INSERT INTO tf.rate_limits(bucket,hits,expires_at) VALUES(${bucket},1,now()+interval '20 minutes') ON CONFLICT(bucket) DO UPDATE SET hits=tf.rate_limits.hits+1 RETURNING hits`;if(row.hits>max)fail(429,"Too many requests. Try again later.")}
async function account(sql,r){const t=cookieToken(r.headers.get("Cookie"));if(!t)fail(401,"Sign in required");const h=await digest(t);const [a]=await sql`SELECT a.id,a.restaurant_id,a.email,a.role,a.email_verified_at,(a.mfa_cipher IS NOT NULL) mfa_enabled,r.name,r.slug,r.state,r.trial_until,r.plan,r.paid_until FROM tf.sessions s JOIN tf.accounts a ON a.id=s.account_id LEFT JOIN tf.restaurants r ON r.id=a.restaurant_id WHERE s.token_hash=${h} AND s.expires_at>now() AND a.active`;if(!a)fail(401,"Sign in required");return a}
function permitted(a,p){if(!can(a.role,p))fail(403,"Access denied")}
function activeTenant(a){if(!a.restaurant_id)fail(403,"Restaurant account required");if(a.state==="SUSPENDED"||(a.state==="TRIAL"&&new Date(a.trial_until)<=new Date())||(a.state==="ACTIVE"&&a.paid_until&&new Date(a.paid_until)<=new Date()))fail(403,"Subscription inactive")}
async function session(sql,id){const token=randomToken(),h=await digest(token);await sql`INSERT INTO tf.sessions(token_hash,account_id,expires_at) VALUES(${h},${id},now()+interval '12 hours')`;return sessionCookie(token)}
async function tenantQuery(sql,a,query){activeTenant(a);const [,result]=await tenantBatch(sql,a.restaurant_id,query);return result}
const uuid=s=>typeof s==="string"&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(s);
async function api(r,env,ctx){const url=new URL(r.url),p=url.pathname,m=r.method;if(!["GET","POST","PATCH","DELETE"].includes(m))fail(405,"Method not allowed");if(m!=="GET"&&p!=="/api/webhooks/razorpay"&&!sameOrigin(r))fail(403,"Origin rejected");if(p==="/api/health"&&m==="GET")return json({status:"ok",version:"4.11.0-service"});if(!env.DATABASE_URL)fail(503,"Database not configured");const sql=neon(env.DATABASE_URL);if(p==="/api/webhooks/razorpay")return webhook({sql,r,env,json,fail,uuid});
const commerce={sql,r,p,m,ctx,json,fail,readBody,uuid,limit,tenantQuery,notify:id=>ctx?.waitUntil(publish(env,id))};
if(p.startsWith("/api/store/"))return store(commerce);
if(p.startsWith("/api/photos/")&&m==="GET")return media(commerce);
if(p.startsWith("/api/platform/setup/"))return platformSetup({sql,r,p,m,env,fail,json,limit,readBody});
if(p==="/api/register")fail(403,"Restaurant onboarding is managed by TableFlow platform administrator");
if(p==="/api/public/restaurant"&&m==="GET"){const slug=url.searchParams.get("slug");if(!validSlug(slug))fail(404,"Restaurant not found");const [v]=await sql`SELECT id,name,slug,state,trial_until,paid_until,website,logo_id,cover_id FROM tf.restaurants WHERE slug=${slug}`;if(!v||v.state==="SUSPENDED"||(v.state==="TRIAL"&&new Date(v.trial_until)<=new Date())||(v.paid_until&&new Date(v.paid_until)<=new Date()))fail(404,"Restaurant unavailable");return json({id:v.id,name:v.name,slug:v.slug,logo_id:v.logo_id,cover_id:v.cover_id,website:websiteProfile(v.website,fail)})}
if(p==="/api/login"&&m==="POST"){await limit(sql,r,"login",10);const b=await readBody(r),email=typeof b.email==="string"?b.email.trim().toLowerCase():"";if(b.portal!=="/super-admin")return restaurantLogin({sql,r,b,env,limit,fail,json,uuid});if(!validEmail(email)||!validPassword(b.password))fail(401,"Invalid credentials");const [a]=await sql`SELECT a.id,a.password_hash,a.active,a.mfa_cipher,a.role,r.slug FROM tf.accounts a LEFT JOIN tf.restaurants r ON r.id=a.restaurant_id WHERE a.email=${email}`;const dummy="pbkdf2-sha256:100000:00000000000000000000000000000000:"+"0".repeat(64);if(!await verifyPassword(b.password,a?.password_hash||dummy)||!a?.active)fail(401,"Invalid credentials");const scope=portalScope(b.portal);if(!scope||!roleAllowed(scope,a))fail(403,"This account does not belong to this portal");if(!await verifyMfa(sql,env,a,b.otp))fail(401,"Invalid authenticator code");return json({ok:true},200,{"Set-Cookie":await session(sql,a.id)})}
if(p==="/api/logout"&&m==="POST"){const t=cookieToken(r.headers.get("Cookie"));if(t){const h=await digest(t);await sql`DELETE FROM tf.sessions WHERE token_hash=${h}`}return json({ok:true},200,{"Set-Cookie":sessionCookie("",0)})}
if(p.startsWith("/api/guest/"))return guestOperations({sql,r,p,m,json,fail,readBody,limit,uuid,digest,randomToken,env,ctx,publish});
const a=await account(sql,r);const scope=portalScope(p==="/api/live"?url.searchParams.get("portal"):r.headers.get("X-TableFlow-Portal"));if(!scope||!roleAllowed(scope,a))fail(403,"Sign in to the correct restaurant portal");
if(!a.mfa_enabled)fail(403,"Authenticator enrollment required");
if(a.role!=="SUPER_ADMIN"){
  activeTenant(a);
  if(a.role==="OWNER"&&scope.role!=="ADMIN")a.role=scope.role;
}
if(p==="/api/me"&&m==="GET")return json({...a,preview:false});
if(p.startsWith("/api/enroll/"))return enrollment({sql,r,a,p,m,env,limit,fail,json,uuid,readBody});
if(p.startsWith("/api/security/"))fail(403,"Use administrator-assisted recovery");
if(p.startsWith("/api/photos/"))return media({...commerce,a});
if(p==="/api/online-orders")return onlineOrders({...commerce,a});
if(p==="/api/website")return siteSettings({sql,a,m,r,readBody,fail,json});
const sub=await subscriptionRoutes({sql,r,p,m,a,env,json,fail,readBody,limit});if(sub)return sub;
if(p==="/api/platform/restaurants"&&m==="GET"){permitted(a,"platform:read");return json(await sql`SELECT r.id,r.name,r.slug,r.state,r.plan,r.trial_until,r.paid_until,r.created_at,(SELECT mfa_cipher IS NOT NULL FROM tf.accounts WHERE restaurant_id=r.id AND role='OWNER' ORDER BY created_at LIMIT 1) owner_enrolled,(SELECT id FROM tf.accounts WHERE restaurant_id=r.id AND role='OWNER' ORDER BY created_at LIMIT 1) owner_id,(SELECT email FROM tf.accounts WHERE restaurant_id=r.id AND role='OWNER' ORDER BY created_at LIMIT 1) owner_email,(SELECT count(*) FROM tf.accounts WHERE restaurant_id=r.id AND active) active_staff FROM tf.restaurants r ORDER BY r.created_at DESC LIMIT 200`)}
if(p==="/api/platform/restaurants"&&m==="PATCH"){permitted(a,"platform:write");const b=await readBody(r);if(!uuid(b.id)||!["TRIAL","ACTIVE","SUSPENDED"].includes(b.state)||!["STARTER","PRO","BUSINESS"].includes(b.plan))fail(400,"Invalid restaurant settings");const [rows]=await sql.transaction([sql`UPDATE tf.restaurants SET state=${b.state},plan=${b.plan} WHERE id=${b.id} RETURNING id`,sql`INSERT INTO tf.audit(restaurant_id,actor_id,event) SELECT id,${a.id},'SUBSCRIPTION_UPDATED' FROM tf.restaurants WHERE id=${b.id}`]);if(!rows.length)fail(404,"Restaurant not found");return json({ok:true})}
activeTenant(a);
if(p==="/api/live"&&m==="GET"){if(!sameOrigin(r)||r.headers.get("Upgrade")?.toLowerCase()!=="websocket")fail(403,"WebSocket origin rejected");if(!env.UPDATES)fail(503,"Live updates unavailable");return connect(env,a.restaurant_id)}
const ops=await operations({sql,r,p,m,a,json,fail,readBody,uuid,tenantQuery});if(ops){if(m!=="GET"&&ops.ok)ctx?.waitUntil(publish(env,a.restaurant_id));return ops;}
if(p==="/api/menu"&&m==="GET"){permitted(a,"menu:read");return json(await tenantQuery(sql,a,sql`SELECT id,name,price_paise,available,stock,spice,prep_minutes,photo_id FROM tf.menu WHERE restaurant_id=${a.restaurant_id} ORDER BY name LIMIT 500`))}
if(p==="/api/menu"&&m==="POST"){permitted(a,"menu:write");const b=await readBody(r),name=typeof b.name==="string"?b.name.trim():"";if(!name||name.length>100||!Number.isInteger(b.price_paise)||b.price_paise<0||b.price_paise>10000000)fail(400,"Invalid item");const id=crypto.randomUUID();await tenantBatch(sql,a.restaurant_id,sql`INSERT INTO tf.menu(restaurant_id,id,name,price_paise) VALUES(${a.restaurant_id},${id},${name},${b.price_paise})`,sql`INSERT INTO tf.audit(restaurant_id,actor_id,event) VALUES(${a.restaurant_id},${a.id},'MENU_CREATED')`);return json({id},201)}
if(p==="/api/menu"&&m==="PATCH"){permitted(a,"menu:write");const b=await readBody(r);if(uuid(b.id)&&typeof b.name==="string"){
  const name=b.name.trim();
  if(!name||name.length>100||!Number.isInteger(b.price_paise)||b.price_paise<0||b.price_paise>10000000||!Number.isInteger(b.prep_minutes)||b.prep_minutes<1||b.prep_minutes>180)fail(400,"Check dish name, price and preparation time");
  const changed=await tenantQuery(sql,a,sql`UPDATE tf.menu SET name=${name},spice=${String(b.spice||'').trim().slice(0,80)},price_paise=${b.price_paise},prep_minutes=${b.prep_minutes} WHERE restaurant_id=${a.restaurant_id} AND id=${b.id} RETURNING id`);
  if(!changed.length)fail(404,"Item not found");
  return json({ok:true});
}if(!uuid(b.id)||typeof b.available!=="boolean")fail(400,"Invalid item");const rows=await tenantQuery(sql,a,sql`UPDATE tf.menu SET available=${b.available} WHERE restaurant_id=${a.restaurant_id} AND id=${b.id} RETURNING id`);if(!rows.length)fail(404,"Item not found");return json({ok:true})}
fail(404,"Not found")}
export default {async fetch(r,env,ctx){const url=new URL(r.url);if(!url.pathname.startsWith("/api/")){
if(/^\/r\/[a-z0-9][a-z0-9-]{2,39}\/pos\/?$/.test(url.pathname)){
  url.pathname=url.pathname.replace(/pos\/?$/,"admin");
  url.searchParams.set("tab","pos");return Response.redirect(url.href,302);
}
if(url.pathname==="/super-admin"||url.pathname==="/super-admin/"||/^\/r\/[a-z0-9][a-z0-9-]{2,39}(?:\/(?:admin|kitchen|waiter|team|order))?\/?$/.test(url.pathname)){url.pathname="/";url.search="";const asset=await env.ASSETS.fetch(new Request(url,{method:"GET"}));return new Response(asset.body,{status:asset.status,headers:asset.headers})}return env.ASSETS.fetch(r);}try{return await api(r,env,ctx)}catch(e){if(e instanceof HttpError)return json({error:e.message},e.status);if(e.code==="P0001")return json({error:e.message},409);if(e.code==="23505")return json({error:"Duplicate record or payment reference"},409);console.error("Request failed",e.code||"internal");return json({error:"Service temporarily unavailable"},503)}}};
