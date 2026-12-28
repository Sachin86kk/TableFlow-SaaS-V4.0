import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync,readdirSync} from "node:fs";
import {PGlite} from "@electric-sql/pglite";
import {platformSetup} from "../src/platform-setup.js";
import {verifyPassword,randomToken} from "../src/security.js";

test("first platform account requires a live operator invitation and one-use email code",async t=>{
  const db=new PGlite();
  t.after(()=>db.close());
  await db.exec("CREATE ROLE tf_runtime");
  for(const file of readdirSync("db").filter(x=>x.endsWith(".sql")).sort())
    await db.exec(readFileSync("db/"+file,"utf8"));
  await db.exec("INSERT INTO tf.platform_invite(email) VALUES('owner@example.org'); SET ROLE tf_runtime");
  const sql=async (strings,...args)=>(await db.query(strings.reduce((s,x,i)=>s+"$"+i+x),args)).rows;
  const mail=[];
  t.mock.method(globalThis,"fetch",async (_,opts)=>{mail.push(JSON.parse(opts.body));return {ok:true}});
  const email="owner@example.org", password=randomToken();
  const call=(action,body,portal="/super-admin")=>platformSetup({
    sql,r:{headers:new Headers({"X-TableFlow-Portal":portal})},p:"/api/platform/setup/"+action,m:"POST",
    env:{MFA_KEY:randomToken(),RESEND_API_KEY:"test",EMAIL_FROM:"test@example.org"},
    fail:(status,msg)=>{throw Error(msg)},json:(_,status=200)=>status,limit:async()=>{},readBody:async()=>body
  });
  await assert.rejects(call("send",{email},"/r/abc/admin"),/portal/);
  await call("send",{email:"other@example.org"});
  assert.equal(mail.length,0);
  await call("send",{email:email.toUpperCase()});
  await call("send",{email});
  assert.equal(mail.length,1);
  assert.deepEqual(mail[0].to,[email]);
  const code=mail[0].text.match(/[0-9a-f]{24}/)[0];
  await assert.rejects(call("confirm",{email,password,code:"a".repeat(24)}),/expired/);
  await assert.rejects(call("confirm",{email,password:"short",code}),/password/);
  await db.exec("UPDATE tf.platform_invite SET sent_at=now()-interval '16 minutes'");
  await assert.rejects(call("confirm",{email,password,code}),/expired/);
  await db.exec("UPDATE tf.platform_invite SET sent_at=now()");
  assert.equal(await call("confirm",{email,password,code}),201);
  await assert.rejects(call("confirm",{email,password,code}),/expired/);
  const [a]=await sql`SELECT * FROM tf.accounts`;
  assert.equal(a.role,"SUPER_ADMIN");
  assert.equal(a.restaurant_id,null);
  assert.ok(a.email_verified_at);
  assert.ok(await verifyPassword(password,a.password_hash));
  await db.exec("RESET ROLE");
  assert.equal((await sql`SELECT event FROM tf.audit`)[0].event,"PLATFORM_ADMIN_CREATED");
});
