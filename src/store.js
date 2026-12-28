import {tenantBatch} from "./tenant.js";
import {digest,validSlug} from "./security.js";
import {websiteProfile} from "./website.js";

const trim=v=>typeof v==="string"?v.trim():"";
const admin=a=>["ADMIN","OWNER"].includes(a.role);

function validJPEG(raw){
  if(!raw.startsWith("\xff\xd8")||!raw.endsWith("\xff\xd9"))return false;
  const word=i=>raw.charCodeAt(i)*256+raw.charCodeAt(i+1);
  let pos=2;
  while(pos+9<raw.length&&raw.charCodeAt(pos)===255){
    const kind=raw.charCodeAt(pos+1),size=word(pos+2);
    if(size<2||pos+2+size>raw.length)return false;
    if(kind===192||kind===194)return size>=8&&[word(pos+5),word(pos+7)].every(n=>n>0&&n<=1600);
    if(kind===218)return false;
    pos+=size+2;
  }
  return false;
}

export async function media({sql,r,p,m,a,json,fail,uuid,limit,readBody,ctx}){
  const [, , ,slot,id]=p.split("/");
  if(m==="GET"&&uuid(slot)&&uuid(id)){
    const cached=await globalThis.caches?.default?.match(r);
    if(cached)return cached;
    const [,[image]]=await tenantBatch(sql,slot,sql`SELECT content FROM tf.photos WHERE restaurant_id=${slot} AND id=${id}`);
    if(!image)fail(404,"Photo unavailable");
    const bytes=Uint8Array.from(atob(image.content),c=>c.charCodeAt(0));
    const response=new Response(bytes,{headers:{"Content-Type":image.content.startsWith("/9j/")?"image/jpeg":"image/webp","Cache-Control":"public, max-age=86400, immutable","X-Content-Type-Options":"nosniff","Content-Security-Policy":"default-src 'none'"}});
    if(globalThis.caches?.default)ctx?.waitUntil(caches.default.put(r,response.clone()).catch(()=>{}));
    return response;
  }
  if(!a||!admin(a)||!["POST","DELETE"].includes(m)||id)fail(403,"Admin required");
  if(!["logo","cover"].includes(slot)&&!uuid(slot))fail(400,"Invalid photo slot");
  await limit(sql,r,"photo-"+a.id,120);
  const rid=a.restaurant_id,photo=m==="DELETE"?null:crypto.randomUUID();
  let data;
  if(photo){
    data=(await readBody(r,402000)).data;
    if(typeof data!=="string"||data.length>400000||!/^(?:UklGR|\/9j\/)[A-Za-z0-9+/]+=*$/.test(data))fail(400,"Use a compressed JPEG or WebP photo");
    let raw;
    try{raw=atob(data)}catch{fail(400,"Invalid photo")}
    if(data.startsWith("/9j/")){
      if(!validJPEG(raw))fail(400,"Invalid JPEG");
    }else{
    const u16=i=>raw.charCodeAt(i)+256*raw.charCodeAt(i+1);
    const u32=i=>u16(i)+65536*u16(i+2);
    let pos=12;
    // Canvas encoders may wrap the opaque VP8 frame with a colour profile.
    if(raw.slice(pos,pos+4)==="VP8X"&&u32(pos+4)===10&&raw.charCodeAt(20)===32){
      pos=30;
      if(raw.slice(pos,pos+4)==="ICCP")pos+=8+u32(pos+4)+(u32(pos+4)%2);
    }
    const size=u32(pos+4);
    if(raw.slice(8,12)!=="WEBP"||raw.slice(pos,pos+4)!=="VP8 "||size<10||
       u32(4)+8!==raw.length||pos+8+size+size%2!==raw.length||
       raw.slice(pos+11,pos+14)!=="\x9d\x01\x2a"||[pos+14,pos+16].some(i=>!(u16(i)&16383)||(u16(i)&16383)>1600))
      fail(400,"Invalid WebP dimensions or format");
    }
  }
  const update=slot==="logo"?sql`UPDATE tf.restaurants SET logo_id=${photo} WHERE id=${rid} RETURNING id`:
    slot==="cover"?sql`UPDATE tf.restaurants SET cover_id=${photo} WHERE id=${rid} RETURNING id`:
    sql`UPDATE tf.menu SET photo_id=${photo} WHERE id=${slot} AND restaurant_id=${rid} RETURNING id`;
  const [,rows]=await tenantBatch(sql,rid,update,photo?
    sql`INSERT INTO tf.photos(restaurant_id,slot,id,content)
      SELECT ${rid},${slot},${photo},${data} WHERE ${slot}::text IN ('logo','cover')
      OR EXISTS(SELECT 1 FROM tf.menu WHERE id::text=${slot} AND restaurant_id=${rid})
      ON CONFLICT(restaurant_id,slot) DO UPDATE SET content=excluded.content,id=excluded.id`:
    sql`DELETE FROM tf.photos WHERE restaurant_id=${rid} AND slot=${slot}`);
  if(!rows.length)fail(404,"Dish not found");
  return json({id:photo});
}

export async function store({sql,r,p,m,readBody,json,fail,uuid,limit,notify}){
  const match=p.match(/^\/api\/store\/([^/]+)(?:\/(orders|track))?$/);
  if(!match||!validSlug(match[1]))fail(404,"Restaurant not found");
  const [,slug,action]=match;
  const [v]=await sql`SELECT id,slug,name,website,tax_bps,logo_id,cover_id FROM tf.restaurants
    WHERE slug=${slug} AND (state='TRIAL' AND trial_until>now() OR state='ACTIVE' AND (paid_until IS NULL OR paid_until>now()))`;
  if(!v)fail(404,"Restaurant unavailable");
  const tx=async q=>(await tenantBatch(sql,v.id,q))[1];
  if(!action&&m==="GET"){
    const menu=await tx(sql`SELECT id,name,price_paise,prep_minutes,stock,photo_id FROM tf.menu
      WHERE restaurant_id=tf.tenant() AND available AND (stock IS NULL OR stock>0) ORDER BY name LIMIT 500`);
    return json({...v,website:websiteProfile(v.website,fail),menu});
  }
  if(!action||m!=="POST")fail(405,"Invalid request");
  const b=await readBody(r);
  if(!/^[a-f0-9]{64}$/.test(trim(b.token)))fail(400,"Invalid order token");
  const hash=await digest(b.token);
  if(action==="orders"){
    await limit(sql,r,"online-"+slug,10);
    const name=trim(b.name),phone=trim(b.phone),mode=b.mode,address=mode==="DELIVERY"?trim(b.address):"";
    if(!name||name.length>80||!/^\+?\d{8,15}$/.test(phone)||!["PICKUP","DELIVERY"].includes(mode)||
      (mode==="DELIVERY"&&(address.length<8||address.length>350)))fail(400,"Check name, phone and delivery address");
    const items=b.items;
    if(!Number.isSafeInteger(b.total)||!Array.isArray(items)||!items.length||items.length>30||
      items.some(i=>!i||!uuid(i.id)||!Number.isInteger(i.qty)||i.qty<1||i.qty>50||!Number.isInteger(i.price)||i.price<0||i.price>10000000)||
      new Set(items.map(i=>i.id.toLowerCase())).size!==items.length)fail(400,"Invalid cart");
    await tx(sql`SELECT tf.checkout_web(${hash},${JSON.stringify(items)}::jsonb,${name},${phone},${address},${mode},${b.total})`);
    notify(v.id);
  }
  const [order]=await tx(sql`SELECT id,status,total,subtotal,tax,fulfillment,items,created_at FROM tf.web_orders WHERE restaurant_id=tf.tenant() AND request_hash=${hash}`);
  if(!order)fail(404,"Order not found");
  return json(order,action==="orders"?201:200);
}

export async function onlineOrders({sql,a,m,r,readBody,json,fail,uuid,notify,tenantQuery}){
  if(!admin(a)&&!["KITCHEN","POS"].includes(a.role))fail(403,"Access denied");
  const tx=q=>tenantQuery(sql,a,q);
  if(m==="GET"){
    const contact=a.role!=="KITCHEN";
    return json(await tx(sql`SELECT id,items,total,subtotal,tax,fulfillment,status,created_at,
      CASE WHEN ${contact} THEN customer END customer,CASE WHEN ${contact} THEN phone END phone,
      CASE WHEN ${contact} THEN address END address FROM tf.web_orders
      WHERE restaurant_id=tf.tenant() AND (status NOT IN ('CANCELLED','COMPLETED') OR created_at>now()-interval '24 hours')
      ORDER BY (status IN ('CANCELLED','COMPLETED')),created_at DESC LIMIT 300`));
  }
  if(m!=="PATCH")fail(405,"Method not allowed");
  const b=await readBody(r);
  if(!uuid(b.id)||!["PREPARING","READY","DISPATCHED","COMPLETED","CANCELLED"].includes(b.next))fail(400,"Invalid update");
  if(a.role==="KITCHEN"&&!["PREPARING","READY"].includes(b.next))fail(403,"Admin or POS required");
  if(b.next==="COMPLETED"&&b.paid!==true)fail(400,"Confirm payment first");
  await tx(sql`SELECT tf.advance_web(${b.id},${b.next},${a.id})`);
  notify(a.restaurant_id);
  return json({ok:true});
}
