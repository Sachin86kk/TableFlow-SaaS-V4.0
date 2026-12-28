import {digest, hashPassword, randomToken, validEmail, validPassword} from "./security.js";

export async function platformSetup({sql,r,p,m,env,fail,json,limit,readBody}) {
  if (m !== "POST" || r.headers.get("X-TableFlow-Portal") !== "/super-admin")
    fail(403,"Use the Super Admin portal");
  const send = p === "/api/platform/setup/send";
  if (!send && p !== "/api/platform/setup/confirm") fail(404,"Not found");
  await limit(sql,r,send ? "platform-send" : "platform-confirm",send ? 5 : 10);
  const b = await readBody(r);
  const email = typeof b.email === "string" ? b.email.trim().toLowerCase() : "";
  if (!validEmail(email)) fail(400,"Enter a valid email");
  if (!/^[a-f0-9]{64}$/i.test(env.MFA_KEY || "") || !env.RESEND_API_KEY || !env.EMAIL_FROM)
    fail(503,"Platform setup requires email delivery and MFA configuration");

  if (send) {
    const code = randomToken().slice(0,24);
    const hash = await digest(code);
    const rows = await sql`UPDATE tf.platform_invite SET sent_at=now(), code_hash=${hash}
      WHERE email=${email} AND claimed_at IS NULL AND valid_until>now()
        AND (sent_at IS NULL OR sent_at < now()-interval '1 minute')
        AND NOT EXISTS (SELECT 1 FROM tf.accounts WHERE role='SUPER_ADMIN' OR email=${email})
      RETURNING email`;
    if (rows.length) {
      const response = await fetch("https://api.resend.com/emails",{
        method:"POST", headers:{Authorization:"Bearer "+env.RESEND_API_KEY,"Content-Type":"application/json"},
        body:JSON.stringify({from:env.EMAIL_FROM,to:[rows[0].email],subject:"TableFlow Super Admin setup",
          text:"Your one-time setup code is "+code+". It expires in 15 minutes. Enter it only on your TableFlow Super Admin portal. Never share this code."})
      });
      if (!response.ok) fail(503,"Email delivery unavailable. Retry after one minute.");
    }
    return json({ok:true});
  }

  const code = typeof b.code === "string" ? b.code.trim().toLowerCase() : "";
  if (!validPassword(b.password)) fail(400,"Use a password of 12–128 characters");
  if (!/^[a-f0-9]{24}$/.test(code)) fail(400,"Invalid setup code");
  const hash = await digest(code);
  const password = await hashPassword(b.password);
  const id = crypto.randomUUID();
  // A concurrent claimant must recheck the invite after the row lock is released.
  const rows = await sql`WITH claimed AS (
    UPDATE tf.platform_invite SET claimed_at=now(), code_hash=NULL
    WHERE email=${email} AND code_hash=${hash} AND claimed_at IS NULL
      AND valid_until>now() AND sent_at>now()-interval '15 minutes'
      AND NOT EXISTS (SELECT 1 FROM tf.accounts WHERE role='SUPER_ADMIN')
    RETURNING email
  ), created AS (
    INSERT INTO tf.accounts(id,restaurant_id,email,password_hash,role,email_verified_at)
    SELECT ${id}::uuid,NULL,email,${password},'SUPER_ADMIN',now() FROM claimed RETURNING id
  ), logged AS (
    INSERT INTO tf.audit(actor_id,event) SELECT id,'PLATFORM_ADMIN_CREATED' FROM created
  ) SELECT id FROM created`;
  if (!rows.length) fail(400,"Invalid or expired invitation or code");
  return json({ok:true},201);
}
