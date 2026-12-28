import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync,readdirSync} from "node:fs";
import {PGlite} from "@electric-sql/pglite";
import {platformSetup} from "../src/platform-setup.js";
import {verifyPassword,randomToken} from "../src/security.js";

import {open,base32,totp,verifyMfa} from "../src/mfa.js";
import {digest} from "../src/security.js";

test("unconfigured platform accounts cannot sign in without MFA",async()=>{
  assert.equal(await verifyMfa(null,{}, {role:"SUPER_ADMIN"}),false);
  assert.equal(await verifyMfa(null,{}, {role:"OWNER"}),true);
});

test("one-time operator key and verified authenticator required without email provider",async t=>{
  const db=new PGlite();
  t.after(()=>db.close());
  await db.exec("CREATE ROLE tf_runtime");
  for(const file of readdirSync("db").filter(x=>x.endsWith(".sql")).sort())
    await db.exec(readFileSync("db/"+file,"utf8"));
  await db.exec("INSERT INTO tf.platform_invite(email) VALUES('owner@example.org'); SET ROLE tf_runtime");
  const sql=async (strings,...args)=>(await db.query(strings.reduce((s,x,i)=>s+"$"+i+x),args)).rows;
  const env={MFA_KEY:randomToken()};
  const email="owner@example.org", password=randomToken();
  const call=(action,body,portal="/super-admin")=>platformSetup({
    sql,r:{headers:new Headers({"X-TableFlow-Portal":portal})},p:"/api/platform/setup/"+action,m:"POST",
    env,fail:(status,msg)=>{throw Error(msg)},json:(body,status)=>status||body,limit:async()=>{},readBody:async()=>body
  });
  const issue=async()=>{
    await db.exec("RESET ROLE");
    const result=await db.query(readFileSync("scripts/issue-platform-key.sql","utf8"));
    await db.exec("SET ROLE tf_runtime");
    return result.rows[0]?.setup_key;
  };
  const token=await issue();
  await assert.rejects(call("send",{email}),/Not found/);
  await assert.rejects(call("start",{email,token},"/r/abc/admin"),/portal/);
  await assert.rejects(call("start",{email:"other@example.org",token}),/expired/);
  await assert.rejects(call("start",{email,token:"a".repeat(32)}),/expired/);
  const {secret,uri,challenge}=await call("start",{email:email.toUpperCase(),token});
  const bytes=await open(challenge,env,"platform-setup:"+email+":"+await digest("platform-setup:"+token));
  assert.equal(base32(bytes),secret);
  assert.equal(new URL(uri).searchParams.get("secret"),secret);
  const step=Math.floor(Date.now()/30000);
  const otp=await totp(bytes,step);
  const body={email,password,token,challenge,otp};
  await assert.rejects(call("confirm",{...body,otp:""}),/Authenticator/);
  await assert.rejects(call("confirm",{...body,password:"short"}),/password/);
  await assert.rejects(call("confirm",{...body,email:"other@example.org"}),/expired/);
  await db.exec("RESET ROLE; UPDATE tf.platform_invite SET valid_until=now()-interval '1 minute'; SET ROLE tf_runtime");
  await assert.rejects(call("confirm",body),/expired/);
  await db.exec("RESET ROLE; UPDATE tf.platform_invite SET valid_until=now()+interval '1 minute'; SET ROLE tf_runtime");
  assert.equal(await call("confirm",body),201);
  await assert.rejects(call("confirm",body),/expired/);
  assert.equal(await issue(),undefined);
  const [a]=await sql`SELECT * FROM tf.accounts`;
  assert.equal(a.role,"SUPER_ADMIN");
  assert.equal(a.restaurant_id,null);
  assert.equal(a.email_verified_at,null);
  assert.ok(await verifyPassword(password,a.password_hash));
  assert.equal(await verifyMfa(sql,env,a,otp),false);
  const next=await totp(bytes,step+1);
  assert.equal(await verifyMfa(sql,env,a,next),true);
  assert.equal(await verifyMfa(sql,env,a,next),false);
  await db.exec("RESET ROLE");
  assert.equal((await sql`SELECT event FROM tf.audit`)[0].event,"PLATFORM_ADMIN_CREATED");
});
