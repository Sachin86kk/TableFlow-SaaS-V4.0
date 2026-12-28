import {base32, newSecret, seal, open, matchStep, verifyMfa} from "./mfa.js";
import {randomToken,digest,validEmail,validSlug,sessionCookie} from "./security.js";
import {portalScope,roleAllowed} from "./portal.js";

const staffRoles=["ADMIN","KITCHEN","WAITER","POS"];
const clean=x=>typeof x==="string"?x.trim():"";

export async function restaurantLogin({sql,r,b,env,limit,fail,json,uuid}) {
  const scope=portalScope(b.portal);
  const accountId=b.account||null;
  if(!scope?.slug || (accountId&&!uuid(accountId)) || r.headers.get("X-TableFlow-Portal")!==b.portal)
    fail(400,"Invalid restaurant portal");
  const invalid=()=>fail(401,"Invalid or already used code. Check your link or wait for the next code.");
  if(typeof b.otp!=="string"||!/^\d{6}$/.test(b.otp)) invalid();
  const [a]=await sql`SELECT a.id,a.role,a.mfa_cipher,r.slug FROM tf.accounts a
    JOIN tf.restaurants r ON r.id=a.restaurant_id
    WHERE r.slug=${scope.slug} AND a.active AND a.mfa_cipher IS NOT NULL
      AND ((${accountId}::uuid IS NULL AND a.role='OWNER') OR a.id=${accountId}::uuid)
      AND r.state<>'SUSPENDED' AND (r.state<>'TRIAL' OR r.trial_until>now())
      AND (r.state<>'ACTIVE' OR r.paid_until IS NULL OR r.paid_until>now())`;
  if(!a||!roleAllowed(scope,a)) invalid();
  // Cap guesses per identity across IPs and all portals as well as the IP limit.
  const bucket=await digest("totp:"+a.id+":"+Math.floor(Date.now()/60000));
  const [rate]=await sql`INSERT INTO tf.rate_limits(bucket,hits,expires_at)
    VALUES(${bucket},1,now()+interval '2 minutes') ON CONFLICT(bucket)
    DO UPDATE SET hits=tf.rate_limits.hits+1 RETURNING hits`;
  if(rate.hits>5) fail(429,"Wait a minute before retrying");
  const step=await matchStep(await open(a.mfa_cipher,env,a.id),b.otp);
  if(step===null) invalid();
  const token=randomToken(), hash=await digest(token);
  const rows=await sql`WITH accepted AS (
    UPDATE tf.accounts SET mfa_last_step=${step}
    WHERE id=${a.id} AND active AND mfa_last_step<${step} AND mfa_cipher=${a.mfa_cipher}
    RETURNING id
  ) INSERT INTO tf.sessions(token_hash,account_id,expires_at)
    SELECT ${hash},id,now()+interval '12 hours' FROM accepted RETURNING account_id`;
  if(!rows.length) invalid();
  return json({ok:true},200,{"Set-Cookie":sessionCookie(token)});
}

export async function enrollment({sql,r,a,p,m,env,limit,fail,json,uuid,readBody}) {
  const platform=a.role==="SUPER_ADMIN";
  if(!platform && a.role!=="OWNER") fail(403,"Access denied");
  if(m!=="POST"||!["/api/enroll/start","/api/enroll/confirm"].includes(p)) fail(404,"Not found");
  if(!/^[a-f0-9]{64}$/i.test(env.MFA_KEY||"")) fail(503,"Configure MFA_KEY first");
  await limit(sql,r,"enroll-"+a.id,20);
  const b=await readBody(r), reset=b.reset===true;
  const start=p.endsWith("/start");
  let email=clean(b.email).toLowerCase(),slug=platform?clean(b.slug):a.slug;
  let role=platform?"OWNER":b.role, name=clean(b.name),rid=a.restaurant_id;
  let version="";
  if(reset){
    if(!uuid(b.id)) fail(400,"Invalid account");
    const [target]=await sql`SELECT u.email,u.role,u.restaurant_id,u.password_hash,t.slug
      FROM tf.accounts u JOIN tf.restaurants t ON t.id=u.restaurant_id
      WHERE u.id=${b.id} AND u.active`;
    if(!target || (platform ? target.role!=="OWNER" :
      target.restaurant_id!==a.restaurant_id || !staffRoles.includes(target.role))) fail(403,"Invalid recovery target");
    ({email,role,restaurant_id:rid,slug}=target);
    version=target.password_hash;
    if(start){
      const [actor]=await sql`SELECT id,mfa_cipher FROM tf.accounts WHERE id=${a.id} AND active`;
      if(!actor?.mfa_cipher || !await verifyMfa(sql,env,actor,b.actorOtp))
        fail(401,"Enter a fresh code from your own authenticator");
      const pending="pending:"+randomToken();
      const [updated]=await sql.transaction([
        sql`UPDATE tf.accounts SET password_hash=${pending},mfa_cipher=NULL,mfa_last_step=-1
          WHERE id=${b.id} AND active AND password_hash=${version} RETURNING id`,
        sql`DELETE FROM tf.sessions WHERE account_id=${b.id} AND EXISTS
          (SELECT 1 FROM tf.accounts WHERE id=${b.id} AND password_hash=${pending})`,
        sql`DELETE FROM tf.mfa_pending WHERE account_id=${b.id}`,
        sql`INSERT INTO tf.audit(restaurant_id,actor_id,event)
          SELECT restaurant_id,${a.id},${"AUTHENTICATOR_REVOKED:"+b.id} FROM tf.accounts
          WHERE id=${b.id} AND password_hash=${pending}`
      ]);
      if(!updated.length) fail(409,"Recovery changed. Reload and retry.");
      version=pending;
    }
    if(!version.startsWith("pending:")) fail(409,"Start recovery first");
  }else{
    if(!validEmail(email)||!validSlug(slug)) fail(400,"Check the email and restaurant address");
    if(platform){
      if(!name||name.length>100||!["STARTER","PRO","BUSINESS"].includes(b.plan))
        fail(400,"Check restaurant name and plan");
    }else if(role==="POS"||!staffRoles.includes(role)) fail(400,"Invalid staff role");
    const taken=await sql`SELECT 1 FROM tf.accounts WHERE email=${email}
      UNION ALL SELECT 1 FROM tf.restaurants WHERE slug=${slug} AND ${platform}::boolean`;
    if(taken.length) fail(409,"Email or restaurant address unavailable");
  }
  const expires=start?Date.now()+600000:b.expires;
  if(!Number.isSafeInteger(expires)||expires<=Date.now()) fail(400,"Setup expired. Start again.");
  const binding=JSON.stringify(["enroll",a.id,role,slug,email,reset?b.id:null,version,expires,name,b.plan]);
  if(start){
    const bytes=newSecret(),secret=base32(bytes);
    const uri="otpauth://totp/"+encodeURIComponent("TableFlow:"+slug+" "+role+" "+email)
      +"?secret="+secret+"&issuer=TableFlow&digits=6&period=30";
    return json({uri,secret,challenge:await seal(bytes,env,binding),expires,email,role});
  }
  let bytes;
  if(typeof b.challenge!=="string"||!/^([a-f0-9]{24}):[a-f0-9]{72}$/.test(b.challenge)) fail(400,"Invalid setup");
  try{bytes=await open(b.challenge,env,binding)}catch{fail(400,"Setup changed. Start again.")}
  const step=await matchStep(bytes,b.otp);
  if(step===null) fail(400,"Invalid authenticator code");
  const id=reset?b.id:crypto.randomUUID(),cipher=await seal(bytes,env,id);
  if(reset){
    const rows=await sql`WITH changed AS (
      UPDATE tf.accounts SET password_hash='totp-only',mfa_cipher=${cipher},mfa_last_step=${step}
      WHERE id=${id} AND active AND password_hash=${version} AND mfa_cipher IS NULL RETURNING id
    ), logged AS (INSERT INTO tf.audit(restaurant_id,actor_id,event)
      SELECT ${rid},${a.id},${"AUTHENTICATOR_REPLACED:"+id} FROM changed)
      SELECT id FROM changed`;
    if(!rows.length) fail(409,"Recovery changed. Start again.");
  }else{
    if(platform) rid=crypto.randomUUID();
    await sql.transaction([
      ...(platform?[sql`INSERT INTO tf.restaurants(id,slug,name,plan) VALUES(${rid},${slug},${name},${b.plan})`]:[]),
      sql`INSERT INTO tf.accounts(id,restaurant_id,email,password_hash,role,mfa_cipher,mfa_last_step)
        VALUES(${id},${rid},${email},'totp-only',${role},${cipher},${step})`,
      sql`INSERT INTO tf.audit(restaurant_id,actor_id,event) VALUES(${rid},${a.id},${platform?"RESTAURANT_PROVISIONED":"STAFF_CREATED"})`
    ]);
  }
  return json({id:rid,account:id,role,slug,name,email},reset?200:201);
}
