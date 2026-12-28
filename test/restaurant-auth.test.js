import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync,readdirSync} from "node:fs";
import {PGlite} from "@electric-sql/pglite";
import {build} from "esbuild";
import {seal,totp,newSecret} from "../src/mfa.js";
import {randomToken,digest,hashPassword} from "../src/security.js";

// Exercise the Worker against the migrated Postgres schema using the runtime role.
test("restaurant enrollment, one-code login, isolated menus, staff and owner recovery",async t=>{
  const db=new PGlite();
  t.after(()=>db.close());
  await db.exec("CREATE ROLE tf_runtime");
  for(const file of readdirSync("db").filter(x=>x.endsWith(".sql")).sort())
    await db.exec(readFileSync("db/"+file,"utf8"));
  const env={DATABASE_URL:"test",MFA_KEY:randomToken()};
  const id=crypto.randomUUID(),adminKey=newSecret(),adminToken=randomToken();
  await db.query("INSERT INTO tf.accounts(id,email,password_hash,role,mfa_cipher) VALUES($1,'hq@example.org',$2,'SUPER_ADMIN',$3)",
    [id,await hashPassword(randomToken()),await seal(adminKey,env,id)]);
  await db.query("INSERT INTO tf.sessions(token_hash,account_id,expires_at) VALUES($1,$2,now()+interval '1 hour')",[await digest(adminToken),id]);
  await db.exec("SET ROLE tf_runtime");
  const sql=(strings,...args)=>{
    const run=async tx=>(await tx.query(strings.reduce((s,x,i)=>s+"$"+i+x),args)).rows;
    return {run,then:(resolve,reject)=>run(db).then(resolve,reject)};
  };
  sql.transaction=queries=>db.transaction(async tx=>{
    const rows=[];
    for(const q of queries)rows.push(await q.run(tx));
    return rows;
  });
  const bundle=await build({entryPoints:["src/worker.js"],bundle:true,write:false,format:"cjs",platform:"node",
    external:["@neondatabase/serverless","cloudflare:workers"]});
  const mod={exports:{}};
  new Function("module","require",bundle.outputFiles[0].text)(mod,key=>key==="cloudflare:workers"?{DurableObject:class{}}:{neon:()=>sql});
  const worker=mod.exports.default;
  const origin="https://example.org",hq="/super-admin",cookie="__Host-tf_session="+adminToken;
  const redirect=await worker.fetch(new Request(origin+"/r/alpha/pos?account=sample"),env,{});
  assert.equal(redirect.status,302);
  assert.equal(redirect.headers.get("Location"),origin+"/r/alpha/admin?account=sample&tab=pos");
  async function api(path,body,portal=hq,session=cookie,status=200,method=body?"POST":"GET"){
    const req=new Request(origin+"/api/"+path,{method,headers:{"Content-Type":"application/json",Origin:origin,Cookie:session,"X-TableFlow-Portal":portal},body:body?JSON.stringify(body):undefined});
    const res=await worker.fetch(req,env,{waitUntil(){}});
    const data=await res.json();
    assert.equal(res.status,status,path+" "+JSON.stringify(data.error));
    return {...data,cookie:res.headers.get("Set-Cookie")?.split(";")[0]};
  }
  function decode(s){
    const bits=Array.from(s,c=>"ABCDEFGHIJKLMNOPQRSTUVWXYZ234567".indexOf(c).toString(2).padStart(5,"0")).join("");
    return Uint8Array.from(bits.match(/.{8}/g),b=>parseInt(b,2));
  }
  const step=Math.floor(Date.now()/30000);
  t.mock.method(Date,"now",()=>step*30000);
  async function enroll(input,portal=hq,session=cookie){
    const result=await api("enroll/start",input,portal,session);
    const key=decode(result.secret);
    const confirm={...input,challenge:result.challenge,expires:result.expires,otp:await totp(key,step-1)};
    await api("enroll/confirm",{...confirm,otp:""},portal,session,400);
    const account=await api("enroll/confirm",confirm,portal,session,input.reset?200:201);
    return {...account,key};
  }
  const restaurant=slug=>enroll({name:slug,slug,email:slug+"@example.org",plan:"STARTER"});
  const a=await restaurant("alpha"),b=await restaurant("bravo");
  const home="/r/alpha/admin",other="/r/bravo/admin",kitchen="/r/alpha/kitchen";
  const login=async (key,portal,account,status=200)=>api("login",{otp:await totp(key,step),portal,account},portal,"",status);
  const first=(await login(a.key,home)).cookie;
  await login(a.key,home,null,401);
  const second=(await login(b.key,other)).cookie;
  await api("me",null,other,first,403);
  assert.equal((await api("me",null,kitchen,first)).role,"KITCHEN");
  for(const panel of ["waiter"])assert.equal((await api("me",null,"/r/alpha/"+panel,first)).role,panel.toUpperCase());
  await api("me",null,"/r/alpha/pos",first,403);
  await api("enroll/start",{role:"POS",email:"pos@example.org"},home,first,400);
  await api("website",{phone:"javascript:invalid"},home,first,400,"PATCH");
  await api("website",{tagline:"Welcome",cover:"Kitchen",theme:"Spice",phone:"+91 1234567890",private:"secret"},home,first,200,"PATCH");
  await api("website",{tagline:"Wrong"},kitchen,first,403,"PATCH");
  const pub=await api("public/restaurant?slug=alpha");
  assert.equal(pub.website.tagline,"Welcome");
  assert.equal(pub.website.private,undefined);
  assert.equal((await api("public/restaurant?slug=bravo")).website.tagline,"");
  const dish=await api("menu",{name:"Dosa",price_paise:10000},home,first,201);
  await api("menu",{id:dish.id,name:"Masala dosa",price_paise:12000,prep_minutes:12},home,first,200,"PATCH");
  await api("menu",{id:dish.id,available:false},other,second,404,"PATCH");
  assert.equal((await api("public/restaurant?slug=alpha")).menu,undefined);
  assert.equal((await api("menu",null,home,first))[0].name,"Masala dosa");
  assert.equal((await api("menu",null,other,second))[0],undefined);
  const image={data:"UklGRjoAAABXRUJQVlA4IC4AAADQAQCdASoEAAQAAUAmJaACdLoB+AADsAD+82mX/mwIGaH0wf+mkeNI8aR8poAA"};
  await api("photos/logo",image,kitchen,first,403);
  await api("photos/logo",{data:"bad"},home,first,400);
  await api("photos/"+dish.id,image,other,second,404);
  const logo=await api("photos/logo",image,home,first);
  const cover=await api("photos/cover",{data:"/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAMCAgICAgMCAgIDAwMDBAYEBAQEBAgGBgUGCQgKCgkICQkKDA8MCgsOCwkJDRENDg8QEBEQCgwSExIQEw8QEBD/2wBDAQMDAwQDBAgEBAgQCwkLEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBD/wAARCAAFAAUDAREAAhEBAxEB/8QAFAABAAAAAAAAAAAAAAAAAAAACf/EABQQAQAAAAAAAAAAAAAAAAAAAAD/xAAVAQEBAAAAAAAAAAAAAAAAAAAGCf/EABQRAQAAAAAAAAAAAAAAAAAAAAD/2gAMAwEAAhEDEQA/AD3VTB3/2Q=="},home,first);
  const photo=await api("photos/"+dish.id,image,home,first);
  const shop=await api("store/alpha");
  assert.equal(shop.logo_id,logo.id);
  assert.equal(shop.cover_id,cover.id);
  assert.equal(shop.menu[0].photo_id,photo.id);
  assert.equal((await api("store/bravo")).menu.length,0);
  const file=await worker.fetch(new Request(origin+"/api/photos/"+a.id+"/"+photo.id),env,{});
  assert.equal(file.headers.get("content-type"),"image/webp");
  assert.equal(Buffer.from(await file.arrayBuffer()).toString("base64"),image.data);
  await api("photos/"+b.id+"/"+photo.id,null,home,"",404);
  await api("photos/logo",{},home,first,200,"DELETE");
  assert.equal((await api("store/alpha")).logo_id,null);
  await api("inventory",{id:dish.id,stock:8,price_paise:12000,prep_minutes:12},home,first,200,"PATCH");
  const buy={name:"Buyer",phone:"9999999999",mode:"PICKUP",items:[{id:dish.id,price:12000,qty:2}],total:24000,token:randomToken()};
  await api("store/alpha/orders",{...buy,mode:"DELIVERY",address:"Street 1"},home,"",409);
  await api("store/alpha/orders",{...buy,total:5},home,"",409);
  await api("store/bravo/orders",buy,home,"",409);
  const web=await api("store/alpha/orders",buy,home,"",201);
  assert.equal((await api("store/alpha/orders",buy,home,"",201)).id,web.id);
  assert.equal((await api("store/alpha")).menu[0].stock,6);
  assert.equal((await api("online-orders",null,kitchen,first))[0].phone,null);
  await api("online-orders",{id:web.id,next:"CANCELLED"},other,second,409,"PATCH");
  await api("online-orders",{id:web.id,next:"CANCELLED"},home,first,200,"PATCH");
  assert.equal((await api("store/alpha")).menu[0].stock,8);
  await api("website",{ordering:"Pickup and delivery"},home,first,200,"PATCH");
  const token=randomToken();
  const delivery=await api("store/alpha/orders",{...buy,mode:"DELIVERY",address:"Street 1",token},home,"",201);
  for(const next of ["PREPARING","READY","DISPATCHED","COMPLETED"])
    await api("online-orders",{id:delivery.id,next,paid:true},home,first,200,"PATCH");
  assert.equal((await api("store/alpha/track",{token},home,"")).status,"COMPLETED");
  const report=await api("report?date="+new Intl.DateTimeFormat("en-CA",{timeZone:"Asia/Kolkata",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date()),null,home,first);
  assert.equal(Number(report.online_collected),24000);
  assert.equal(Number(report.online_value),24000);
  assert.equal((await api("overview",null,home,first)).tables.length,0);
  const table=await api("tables",{label:"Garden 1"},home,first,201);
  const path="guest/"+table.qr_token;
  // Simulate an accidentally privileged connection, just as on an owner login.
  await db.exec("RESET ROLE");
  const foreignDish=await api("menu",{name:"Masala dosa",price_paise:9900},other,second,201);
  await api("tables",{label:"Other table"},other,second,201);
  assert.equal((await api("tables",null,home,first))[1],undefined);
  assert.equal((await api("inventory",null,home,first))[1],undefined);
  assert.equal((await api("store/alpha")).menu.length,1);
  assert.equal((await api("online-orders",null,other,second))[0],undefined);
  const tableLogo=await api("photos/logo",image,home,first);
  await api("website",{tagline:"Welcome to Alpha",theme:"Spice",ordering:"Paused"},home,first,200,"PATCH");
  await api(path+"?slug=bravo",null,other,"",404);
  const g1=await api(path+"?slug=alpha",null,home,""),g2=await api(path,null,home,"");
  assert.equal(g1.table,"Garden 1");
  assert.equal(g1.slug,"alpha");
  assert.equal(g1.website.tagline,"Welcome to Alpha");
  assert.equal(g1.website.theme,"Spice");
  assert.equal(g1.cover_id,cover.id);
  assert.equal(g1.logo_id,tableLogo.id);
  assert.equal(g1.menu[0].name,"Masala dosa");
  assert.deepEqual(g1.menu.map(i=>i.id),[dish.id]);
  await api(path+"/cart",{id:foreignDish.id},home,g1.cookie,409);
  await db.exec("SET ROLE tf_runtime");
  const order=()=>({request_id:crypto.randomUUID(),items:[{id:dish.id,qty:1}]});
  const reserve=guest=>api(path+"/cart",{id:dish.id},home,guest);
  await reserve(g1.cookie);
  await reserve(g1.cookie);
  await api(path,null,home,g2.cookie,423);
  await api(path+"/cart",{id:dish.id},home,g2.cookie,423);
  await api(path+"/cart",{release:true},home,g2.cookie,423);
  await api(path+"/order",order(),home,g2.cookie,423);
  await api(path+"/cart",{release:true},home,g1.cookie);
  await reserve(g2.cookie);
  await db.transaction(async tx=>{
    await tx.query("SELECT set_config('tf.tenant',$1,true)",[a.id]);
    await tx.query("UPDATE tf.dining_tables SET cart_until=now()-interval '1 second' WHERE id=$1",[table.id]);
  });
  await reserve(g1.cookie);
  await api(path+"/order?slug=bravo",order(),other,g1.cookie,404);
  const ticket=await api(path+"/order?slug=alpha",order(),home,g1.cookie,201);
  await api(path+"/cart",{release:true},home,g1.cookie);
  await api(path,null,home,g2.cookie,423);
  await api(path+"/order",order(),home,g2.cookie,423);
  assert.equal((await api(path,null,home,g1.cookie)).orders.length,1);
  await api(path+"/cancel",{id:ticket.id},home,g1.cookie);
  const dining=await api(path+"/order",order(),home,g2.cookie,201);
  for(const [expected,next] of [["RECEIVED","PREPARING"],["PREPARING","READY"],["READY","SERVED"]])
    await api("orders",{id:dining.id,expected,next},home,first,200,"PATCH");
  const session_id=(await api("tables",null,home,first))[0].session_id;
  const bill=await api("bill",{table_id:table.id,session_id,expected_subtotal:12000,extra_bps:0},home,first,201);
  const pay=()=>api("payments",{request_id:crypto.randomUUID(),invoice_id:bill.id,confirmed:true,amount:6000,method:"CASH"},home,first);
  await pay();
  await api(path,null,home,"",423);
  await pay();
  assert.equal((await api(path,null,home,"")).status,"NEW");
  const guests=await Promise.all([api(path,null,home,""),api(path,null,home,"")]);
  const attempts=await Promise.all(guests.map(g=>worker.fetch(new Request(origin+"/api/"+path+"/cart",{
    method:"POST",headers:{"Content-Type":"application/json",Origin:origin,Cookie:g.cookie,"X-TableFlow-Portal":home},
    body:JSON.stringify({id:dish.id})
  }),env,{waitUntil(){}})));
  assert.deepEqual(attempts.map(x=>x.status).sort(),[200,423]);
  assert.equal((await api("tables",null,home,first))[0].cart_held,true);
  await api(path+"/cart",{release:true},home,guests[attempts.findIndex(x=>x.ok)].cookie);
  const staff=await enroll({email:"cook@example.org",role:"KITCHEN"},home,first);
  await login(staff.key,home,staff.account,401);
  const cook=(await login(staff.key,kitchen,staff.account)).cookie;
  await api("menu",{name:"Hidden",price_paise:10},kitchen,cook,403);
  await api("enroll/start",{reset:true,id:b.account},home,first,403);
  await api("enroll/start",{reset:true,id:a.account,actorOtp:""},hq,cookie,401);
  const reset={reset:true,id:a.account,actorOtp:await totp(adminKey,step)};
  const setup=await api("enroll/start",reset);
  await api("me",null,home,first,401);
  await login(a.key,home,null,401);
  const key=decode(setup.secret);
  const confirm={reset:true,id:a.account,challenge:setup.challenge,expires:setup.expires,otp:await totp(key,step-1)};
  await api("enroll/confirm",confirm);
  await api("enroll/confirm",confirm,hq,cookie,409);
  await login(key,home);
  await api("me",null,other,second);
});
