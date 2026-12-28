const fields={tagline:90,about:480,hours:140,address:240,phone:25};
export function websiteProfile(b,fail){
  const profile={};
  for(const [key,max] of Object.entries(fields)){
    const value=b[key]??"";
    if(typeof value!=="string"||value.trim().length>max)fail(400,"Check "+key+" (maximum "+max+" characters)");
    profile[key]=value.trim();
  }
  if(profile.phone && !/^\+?[\d\s()-]+$/.test(profile.phone))fail(400,"Enter a valid contact number");
  if(profile.phone&&!/^\d{6,15}$/.test(profile.phone.replace(/\D/g,"")))fail(400,"Use 6–15 digits for the phone number");
  profile.theme=["Forest","Spice","Midnight"].includes(b.theme)?b.theme:"Forest";
  profile.cover=b.cover==="Kitchen"?"Kitchen":"Dining room";
  profile.ordering=["Pickup","Pickup and delivery","Paused"].includes(b.ordering)?b.ordering:"Pickup";
  return profile;
}
export async function siteSettings({sql,a,m,r,readBody,fail,json}){
  if(!["ADMIN","OWNER"].includes(a.role))fail(403,"Access denied");
  if(m==="GET"){
    const [row]=await sql`SELECT website,logo_id,cover_id FROM tf.restaurants WHERE id=${a.restaurant_id}`;
    return json({...websiteProfile(row.website,fail),logo_id:row.logo_id,cover_id:row.cover_id});
  }
  if(m!=="PATCH")fail(405,"Method not allowed");
  const profile=websiteProfile(await readBody(r),fail);
  await sql.transaction([
    sql`UPDATE tf.restaurants SET website=${JSON.stringify(profile)}::jsonb WHERE id=${a.restaurant_id}`,
    sql`INSERT INTO tf.audit(restaurant_id,actor_id,event) VALUES(${a.restaurant_id},${a.id},'WEBSITE_UPDATED')`
  ]);
  return json({ok:true});
}
