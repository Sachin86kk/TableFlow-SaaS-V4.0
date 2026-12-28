import {digest, hashPassword, validEmail, validPassword} from "./security.js";
import {base32, matchStep, newSecret, open, seal} from "./mfa.js";

export async function platformSetup({sql,r,p,m,env,fail,json,limit,readBody}) {
  if (m !== "POST" || r.headers.get("X-TableFlow-Portal") !== "/super-admin")
    fail(403,"Use the Super Admin portal");
  const start = p === "/api/platform/setup/start";
  if (!start && p !== "/api/platform/setup/confirm") fail(404,"Not found");
  await limit(sql,r,start ? "platform-start" : "platform-confirm",10);
  if (!/^[a-f0-9]{64}$/i.test(env.MFA_KEY || ""))
    fail(503,"Configure MFA_KEY in the Worker before setup");
  const b = await readBody(r);
  const email = typeof b.email === "string" ? b.email.trim().toLowerCase() : "";
  const token = typeof b.token === "string" ? b.token.trim().toLowerCase() : "";
  const invalid = () => fail(400,"Invalid or expired setup key");
  if (!validEmail(email) || !/^[a-f0-9]{32}$/.test(token)) invalid();
  const hash = await digest("platform-setup:"+token);
  const binding = "platform-setup:"+email+":"+hash;
  if (start) {
    const rows = await sql`SELECT 1 FROM tf.platform_invite
      WHERE email=${email} AND code_hash=${hash} AND claimed_at IS NULL AND valid_until>now()
        AND NOT EXISTS (SELECT 1 FROM tf.accounts WHERE role='SUPER_ADMIN' OR email=${email})`;
    if (!rows.length) invalid();
    const bytes = newSecret(), secret = base32(bytes);
    const challenge = await seal(bytes,env,binding);
    const uri = "otpauth://totp/"+encodeURIComponent("TableFlow:"+email)
      +"?secret="+secret+"&issuer=TableFlow&digits=6&period=30";
    return json({secret,uri,challenge});
  }
  if (!validPassword(b.password)) fail(400,"Use a password of 12–128 characters");
  if (typeof b.challenge !== "string" || !/^[a-f0-9]{24}:[a-f0-9]{72}$/.test(b.challenge)) invalid();
  let bytes;
  try { bytes = await open(b.challenge,env,binding); } catch { invalid(); }
  const step = await matchStep(bytes,b.otp);
  if (step === null) fail(400,"Invalid Google Authenticator code");
  const id = crypto.randomUUID();
  const cipher = await seal(bytes,env,id);
  const password = await hashPassword(b.password);
  const rows = await sql`WITH claimed AS (
    UPDATE tf.platform_invite SET claimed_at=now(), code_hash=NULL
    WHERE email=${email} AND code_hash=${hash} AND claimed_at IS NULL
      AND valid_until>now()
      AND NOT EXISTS (SELECT 1 FROM tf.accounts WHERE role='SUPER_ADMIN')
    RETURNING email
  ), created AS (
    INSERT INTO tf.accounts(id,restaurant_id,email,password_hash,role,mfa_cipher,mfa_last_step)
    SELECT ${id}::uuid,NULL,email,${password},'SUPER_ADMIN',${cipher},${step} FROM claimed RETURNING id
  ), logged AS (
    INSERT INTO tf.audit(actor_id,event) SELECT id,'PLATFORM_ADMIN_CREATED' FROM created
  ) SELECT id FROM created`;
  if (!rows.length) invalid();
  return json({ok:true},201);
}
