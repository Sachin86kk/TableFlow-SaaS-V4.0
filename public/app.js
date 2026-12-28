import icons from "./ui/icons.js?v=47";
function icon(name,parent,size=20){
  const ns="http://www.w3.org/2000/svg",svg=document.createElementNS(ns,"svg");
  for(const [k,v] of Object.entries({width:size,height:size,viewBox:"0 0 24 24",stroke:"currentColor",fill:"none","stroke-width":1.8,"stroke-linecap":"round","stroke-linejoin":"round","aria-hidden":true}))svg.setAttribute(k,v);
  for(const [tag,attrs] of icons[name]||icons.Store){
    const node=document.createElementNS(ns,tag);
    for(const [k,v] of Object.entries(attrs))node.setAttribute(k,v);
    svg.append(node);
  }
  parent.append(svg);return svg;
}
const navIcons={Website:"Globe","Platform overview":"LayoutGrid",Restaurants:"Store",Overview:"LayoutGrid",Menu:"BookOpen",Inventory:"Package",Tables:"Table2",Orders:"ClipboardList",Kitchen:"ChefHat",Service:"ConciergeBell",POS:"ReceiptText",Offers:"Percent",Reports:"ChartColumn",Settings:"Settings",Staff:"Users",Subscription:"CreditCard",Security:"ShieldCheck"};
function wordmark(parent){
  const mark=el("div",undefined,parent);mark.className="wordmark";
  icon("ConciergeBell",mark,24);el("strong","TableFlow",mark);return mark;
}
function teamHome(r){
  document.body.dataset.view="restaurant-home";app.replaceChildren();
  const home=el("div");home.className="home";
  const head=el("div",undefined,home);head.className="mast";wordmark(head);
  linkTo(head,"Restaurant website","/r/"+slug,"ArrowLeft");
  const hero=el("div",undefined,home);hero.className="welcome";
  const intro=el("div",undefined,hero);
  el("small","TEAM ACCESS",intro);
  el("h1",r.name,intro);
  const stamp=el("div",undefined,intro);stamp.className="ornament";icon("Utensils",stamp,22);
  const row=el("div",undefined,home);row.className="row";
  el("h2","Choose your workspace",row);
  const secure=el("span",undefined,row);icon("LockKeyhole",secure,15);secure.append("Team access");
  const cards=el("nav",undefined,home);cards.className="portals";
  for(const [key,title,desc,glyph] of [
    ["admin","Admin","Menu, POS, tables & reports","Store"],
    ["kitchen","Kitchen","Tickets & preparation","ChefHat"],
    ["waiter","Waiter","Table service & requests","ConciergeBell"],

  ]){
    const link=el("a",undefined,cards);link.dataset.role=key;link.href="/r/"+r.slug+"/"+key;
    icon(glyph,el("span",undefined,link),27);icon("ArrowUpRight",link,21);
    el("h3",title,link);el("p",desc,link);
  }
}
async function signIn(data){
  await api("/login",{...data,portal:path});
  const ok=el("div");ok.className="verified";ok.setAttribute("role","status");
  icon("Check",el("span",undefined,ok),38);el("strong","Signed in",ok);
  await new Promise(done=>setTimeout(done,matchMedia("(prefers-reduced-motion: reduce)").matches?120:800));
  ok.remove();tab="";await boot();
}
function login(){
  clearTimer();document.body.dataset.view="login";app.replaceChildren();
  const frame=el("div");frame.className="login-frame";
  const picture=el("div",undefined,frame);picture.className="login-hero";wordmark(picture);
  el("h1",platform?"One home for your restaurants.":brand,picture);
  const panel=el("div",undefined,frame);panel.className="login-panel";
  if(!platform){
    const back=el("a",undefined,panel);back.href="/r/"+slug+"/team";icon("ArrowLeft",back,16);back.append("All workspaces");
  }
  const s=section(panel,platform?"Super Admin sign in":titleCase(portal)+" sign in");
  const fields=platform?[["email","Email address","email"],["password","Password","password"]]:[];
  el("p",platform?"Use your platform account and authenticator.":staffId?"Use your personal Google Authenticator code.":"Enter the owner code or open your personal staff link.",s);
  const f=form(s,[...fields,["otp","Google Authenticator code","text"]],b=>signIn({...b,account:staffId}),"Sign in");
  digitBoxes(f,true);

  if(platform)btn("Set up first Super Admin",()=>setupAdmin(s),s).className="quiet";
}
const tabLabel=t=>({POS:"POS & Billing",Tables:"Tables & QR",Offers:"Discounts",Service:"Service calls"})[t]||t;
function sidebar(shell,top){
  const side=el("aside",undefined,shell);side.className="sidebar";shell.prepend(side);
  wordmark(side);
  const identity=el("div",undefined,side);identity.className="identity";
  el("strong",platform?"Super Admin":current.name,identity);
  el("small",platform?"Platform management":titleCase(portal)+" workspace",identity);
  const nav=el("nav",undefined,side);nav.setAttribute("aria-label","Workspace");
  const drawer=el("dialog",undefined,shell);drawer.className="drawer";drawer.setAttribute("aria-label","Navigation");
  const close=btn("Close",()=>drawer.close(),side);close.className="dismiss";icon("X",close,18);
  drawer.onclose=()=>shell.prepend(side);
  drawer.onclick=e=>{if(e.target===drawer)drawer.close()};
  const trigger=btn("",()=>{drawer.append(side);drawer.showModal();close.focus()},top);
  trigger.setAttribute("aria-label","Open navigation");trigger.className="trigger";icon("Menu",trigger,22);
  for(const t of tabs()){
    const b=btn("",async()=>{if(drawer.open)drawer.close();tab=t;await workspace()},nav);
    icon(navIcons[t],b,19);el("span",tabLabel(t),b);
    if(t===tab){b.className="selected";b.setAttribute("aria-current","page")}
  }
  const account=el("div",undefined,side);account.className="account";
  el("small",current.email,account);
  const out=btn("",async()=>{await api("/logout",{});current=null;login()},account);
  icon("LogOut",out,17);out.append("Sign out");
}
function locked(){
  clearTimer();cart.clear();orderRequest=null;guestData=null;app.replaceChildren();
  const s=el("section");s.className="locked";icon("LockKeyhole",s,34);
  el("h2","Table already booked",s);el("p","Another device is using this table. Continue on that device or ask your waiter for help.",s);
  btn("Check again",guest,s);
}
function linkTo(parent,text,href,glyph){
  const a=el("a",undefined,parent);a.href=href;
  if(glyph)icon(glyph,a,18);a.append(text);return a;
}
function digitBoxes(f,automatic=false){
  const input=f.elements.otp||f.elements.actorOtp;
  const wrap=document.createElement("span");wrap.className="code-boxes";
  input.replaceWith(wrap);wrap.append(input);
  Object.assign(input,{inputMode:"numeric",maxLength:6,pattern:"[0-9]{6}",autocomplete:"one-time-code"});
  const cells=Array.from({length:6},()=>{const cell=el("span","",wrap);cell.setAttribute("aria-hidden","true");return cell});
  const error=f.querySelector(".error");error.setAttribute("role","alert");
  function draw(){
    const value=input.value;
    cells.forEach((cell,i)=>{
      if(cell.textContent!==(value[i]||"")){
        cell.textContent=value[i]||"";
        if(value[i]&&!matchMedia("(prefers-reduced-motion: reduce)").matches)
          cell.animate([{transform:"scale(.88)"},{transform:"scale(1.06)"},{transform:"scale(1)"}],{duration:190});
      }
      cell.classList.toggle("cursor",i===Math.min(input.selectionStart??value.length,5));
    });
  }
  const submit=f.querySelector('[type=submit]');
  function update(){
    const clean=input.value.replace(/\D/g,"").slice(0,6);
    if(clean!==input.value)input.value=clean;
    draw();
    if(automatic&&clean.length===6&&!submit.disabled&&f.checkValidity())f.requestSubmit();
  }
  input.oninput=update;
  input.onpaste=e=>{
    const digits=e.clipboardData.getData("text").replace(/\D/g,"");
    if(digits.length===6){e.preventDefault();input.value=digits;update()}
  };
  input.onclick=e=>{
    const box=wrap.getBoundingClientRect(),at=Math.min(input.value.length,Math.floor(6*(e.clientX-box.left)/box.width));
    if(at>=0)input.setSelectionRange(at,at+1);draw();
  };
  input.onkeyup=input.onfocus=draw;
  if(automatic){
    const send=f.onsubmit;
    f.onsubmit=async e=>{
      e.preventDefault();if(submit.disabled)return;
      input.readOnly=true;wrap.classList.add("checking");submit.textContent="Verifying…";
      try{await send(e)}finally{
        input.readOnly=false;wrap.classList.remove("checking");submit.textContent="Sign in";
        if(error.textContent){input.value="";input.focus();draw();
          if(!matchMedia("(prefers-reduced-motion: reduce)").matches)wrap.animate([{transform:"translateX(-5px)"},{transform:"translateX(5px)"},{transform:"none"}],{duration:220});
        }
      }
    };
    if(!platform)input.focus({preventScroll:true});
  }
  draw();
}
async function scanTable(){
  const d=dialog("Scan your table QR"),msg=el("p","Point your camera at the code on your table.",d);
  let stream,timer;
  function stop(){clearTimeout(timer);stream?.getTracks().forEach(t=>t.stop())}
  d.addEventListener("close",stop);window.addEventListener("pagehide",stop,{once:true});
  try{
    const {default:decode}=await import("/scan.js");
    if(!d.open)return;
    stream=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:"environment"}},audio:false});
    if(!d.open){stop();return}
    const video=el("video",undefined,d);
    video.muted=true;video.playsInline=true;video.srcObject=stream;await video.play();
    const canvas=document.createElement("canvas"),ctx=canvas.getContext("2d",{willReadFrequently:true});
    function watch(){
      if(!d.open){stop();return}
      if(video.videoWidth&&video.videoHeight){
        const w=canvas.width=Math.min(680,video.videoWidth);
        const h=canvas.height=Math.round(w*video.videoHeight/video.videoWidth);
        ctx.drawImage(video,0,0,w,h);
        const code=decode(ctx.getImageData(0,0,w,h).data,w,h);
        if(code){
          try{
            const url=new URL(code.data),token=url.searchParams.get("table");
            if(url.origin===location.origin&&url.pathname==="/r/"+slug&&/^[a-f0-9]{64}$/.test(token)){
              stop();d.close();location.assign("/r/"+slug+"?table="+token);return;
            }
          }catch{}
          msg.textContent="Use a table QR from this restaurant.";
        }
      }
      timer=setTimeout(watch,220);
    }
    watch();
  }catch{stop();msg.textContent="Open your phone’s camera and scan the QR code on your table to order."}
}
function publicSite(r){
  const w=r.website||{},base="/r/"+slug;
  document.body.dataset.view="site";app.replaceChildren();
  const site=el("div");site.className="site";site.dataset.palette=w.theme||"Forest";
  const header=el("div",undefined,site);header.className="site-header";
  const logo=linkTo(header,r.name,base,"Utensils");logo.className="site-logo";
  const nav=el("nav",undefined,header);
  linkTo(nav,"Visit us","#visit");
  linkTo(nav,"Team sign in",base+"/team","LockKeyhole");
  const cover=el("div",undefined,site);cover.className="cover";
  const photo=el("img",undefined,cover);photo.alt="";photo.src=w.cover==="Kitchen"?"/kitchen.webp":"/dining.webp";
  const text=el("div",undefined,cover);
  el("small","WELCOME TO",text);el("h1",r.name,text);
  el("p",w.tagline||"Take a seat. Order from your table and follow every dish from kitchen to table.",text);
  const scan=btn("Scan table QR",scanTable,text);scan.prepend(icon("ScanLine",scan,21));
  if(w.phone)linkTo(text,"Call us","tel:"+w.phone.replace(/[^+0-9]/g,""),"Phone");
  const visit=el("div",undefined,site);visit.id="visit";
  if(w.about){el("h2","Our story",visit);el("p",w.about,visit)}
  const details=el("div",undefined,visit);details.className="visit-grid";
  const info=(glyph,title,value)=>{
    const box=el("div",undefined,details);icon(glyph,box,25);el("h3",title,box);el("p",value,box);return box;
  };
  if(w.address)linkTo(info("MapPin","Find us",w.address),"Get directions","https://www.google.com/maps/search/?api=1&query="+encodeURIComponent(r.name+" "+w.address),"ArrowUpRight");
  if(w.hours)info("Clock","Opening hours",w.hours);
  if(w.phone)linkTo(info("Phone","Contact us","Call the restaurant directly."),w.phone,"tel:"+w.phone.replace(/[^+0-9]/g,""));
  if(!details.children.length){
    info("QrCode","Scan at your table","Use the QR on your table to open the menu.");
    info("CookingPot","Order together","Add dishes for everyone from the same phone.");
    info("ConciergeBell","Table service","Follow your order, call a waiter or request the bill.");
  }
  const footer=el("div",undefined,site);footer.className="site-footer";el("strong",r.name,footer);linkTo(footer,"Team sign in",base+"/team","LockKeyhole");
}
async function editSite(body){
  const w=await api("/website"),s=section(body,"Your restaurant website");
  el("p","Changes are public as soon as you save. Your menu stays behind the table QR.",s);
  const link=linkTo(s,"Open website","/r/"+slug,"ExternalLink");link.target="_blank";link.rel="noopener";
  btn("Copy link",async()=>{await navigator.clipboard.writeText(link.href);notice("Website link copied")},s).className="quiet";
  const f=form(s,[["tagline","Welcome message","text",w.tagline],["about","Our story","text",w.about],["hours","Opening hours","text",w.hours],["address","Address","text",w.address],["phone","Public phone","tel",w.phone]].map(row=>[...row,[],true]).concat([
    ["theme","Colour palette","select",w.theme,["Forest","Spice","Midnight"]],["cover","Cover image","select",w.cover,["Dining room","Kitchen"]]
  ]),async b=>{await api("/website",b,"PATCH");notice("Website updated")},"Save website");
  for(const [field,length] of Object.entries({tagline:90,about:480,hours:140,address:240,phone:25}))f.elements[field].maxLength=length;
}

const app=document.querySelector("#app"), money=n=>"₹"+(Number(n||0)/100).toFixed(2);
const qr=new URL(location.href).searchParams.get("table"), path=location.pathname.replace(/\/$/,"")||"/",route=path.match(/^\/r\/([a-z0-9][a-z0-9-]{2,39})(?:\/(admin|kitchen|waiter|team))?$/),slug=route?.[1],portal=route?.[2],platform=path==="/super-admin";let brand="TableFlow",sound=false,seenAlerts=null;document.body.dataset.theme=platform?"platform":"restaurant";document.body.dataset.workspace=qr?"guest":portal||"home";const titleCase=s=>s.charAt(0).toUpperCase()+s.slice(1);
let socket=null;let current=null,tab="",generation=0,timer=null,cart=new Map(),orderRequest=null,guestData=null;
function el(tag,text,parent=app){const e=document.createElement(tag);if(text!==undefined)e.textContent=text;parent.append(e);return e}
function btn(text,fn,parent=app){const b=el("button",text,parent);if(/^(Add |Create |Register |New )/.test(text))b.prepend(icon("Plus",b,17));b.type="button";b.onclick=async()=>{b.disabled=true;try{await fn()}catch(e){notice(e.message)}finally{b.disabled=false}};return b}
function notice(text){let n=document.querySelector("#notice");if(!n){n=el("div","",document.body);n.id="notice";n.setAttribute("role","status")}n.textContent=text;clearTimeout(n._t);n._t=setTimeout(()=>n.remove(),4500)}
async function api(path,body,method){const r=await fetch("/api"+path,{method:method||(body===undefined?"GET":"POST"),headers:{"Content-Type":"application/json","X-TableFlow-Portal":location.pathname.replace(/\/$/,"")||"/"},cache:"no-store",...(body===undefined?{}:{body:JSON.stringify(body)})});let j;try{j=await r.json()}catch{const e=Error("API returned an unexpected response. Check the deployed Worker version.");e.status=r.status;throw e}if(!r.ok){if(qr&&path.endsWith("/order")&&(r.status===423||j.error==="Table already booked"))locked();const e=Error(j.error||"Request failed");e.status=r.status;throw e}return j}
function form(parent,fields,action,label){const f=el("form",undefined,parent);for(const field of fields){const [name,title,type,value="",opts=[],optional=false]=field;const l=el("label",title,f),x=el(type==="select"?"select":"input",undefined,l);x.name=name;x.required=!optional;if(type==="select"){for(const v of opts){const o=el("option",typeof v==="string"?v:v.label,x);o.value=typeof v==="string"?v:v.value}}else{x.type=type;if(type==="number")x.step="any";if(type==="password"){x.minLength=12;x.maxLength=128;x.autocomplete=label==="Sign in"?"current-password":"new-password"}}x.value=value}const b=el("button",label,f);b.type="submit";if(/^(Add |Create )/.test(label))b.prepend(icon("Plus",b,17));const err=el("p","",f);err.className="error";f.onsubmit=async e=>{e.preventDefault();if(b.disabled)return;b.disabled=true;err.textContent="";try{await action(Object.fromEntries(new FormData(f)))}catch(e){err.textContent=e.message}finally{b.disabled=false}};if(label!=="Sign in"&&(f.elements.otp||f.elements.actorOtp))digitBoxes(f);return f}
function section(parent,title){const s=el("section",undefined,parent);el("h2",title,s);return s}
function line(parent,label,value){const r=el("div",undefined,parent);r.className="item";el("span",label,r);el("strong",value,r);return r}
function clearTimer(){clearTimeout(timer);timer=null;if(socket){socket.onclose=null;socket.close();socket=null}}
function setupAdmin(s){
  s.replaceChildren();
  el("h2","Set up Google Authenticator",s);
  el("p","Use the private setup key from Neon. You only need it once.",s);
  const f=form(s,[["email","Invited email","email"],["token","One-time setup key","password"]],async ({email,token})=>{
    const result=await api("/platform/setup/start",{email,token});
    s.replaceChildren();
    el("h2","Scan with Google Authenticator",s);
    el("p","Tap + in Google Authenticator and scan this QR code, or enter the key below. Keep it private.",s);
    const canvas=el("canvas",undefined,s);
    try{
      const {default:QRCode}=await import("/qr.js");
      await QRCode.toCanvas(canvas,result.uri,{width:210});
    }catch{canvas.remove()}
    el("code",result.secret,s).style.overflowWrap="anywhere";
    form(s,[["password","New password (12–128 characters)","password"],["repeat","Repeat password","password"],["otp","Current 6-digit code","text"]],async ({otp,password,repeat})=>{
      if(password!==repeat)throw Error("Passwords do not match");
      await api("/platform/setup/confirm",{email,token,challenge:result.challenge,password,otp});
      login();
      el("p","Account created. Wait for the next Google Authenticator code to sign in.",app.querySelector("section"));
    },"Create account");
    btn("Back to sign in",login,s);
  },"Show QR code");
  f.elements.token.autocomplete="off";
  btn("Back to sign in",login,s);
}
function restaurantLogo(parent,name=brand){const logo=el("div",undefined,parent);logo.className="logo";icon("ConciergeBell",logo,24);el("strong",name,logo);el("span",".",logo).className="logo-dot";return logo}
const staffId=new URL(location.href).searchParams.get("account");
function staffLink(parent,a){
  const url=location.origin+"/r/"+current.slug+"/"+(a.role==="POS"?"admin":a.role.toLowerCase())+"?account="+a.id;
  const link=el("a","Personal sign-in link",parent);link.href=url;
  btn("Copy link",async()=>{await navigator.clipboard.writeText(url);notice("Staff link copied")},parent);
}
function recover(id,label,linked){
  const d=dialog(linked?"Replace authenticator":"Set up authenticator");
  el("p","Verify the identity of "+label+" first. Continuing immediately signs them out and disables their old key. If interrupted, restart recovery here.",d);
  form(d,[["actorOtp","Your own fresh 6-digit code","text"]],async ({actorOtp})=>{
    await enroll({id,reset:true},d,actorOtp);
  },linked?"Revoke old key and show new QR":"Sign out old sessions and show QR");
}
async function enroll(data,d,actorOtp){
  const result=await api("/enroll/start",{...data,actorOtp});
  d.replaceChildren();
  el("h2","Set up Google Authenticator",d);
  el("p",result.email+" · "+result.role,d);
  el("p","Have the account holder scan this private QR in Google Authenticator and enter their code within 10 minutes.",d);
  const canvas=el("canvas",undefined,d);
  try{const {default:QR}=await import("/qr.js");await QR.toCanvas(canvas,result.uri,{width:230})}catch{canvas.remove()}
  const details=el("details",undefined,d);el("summary","Manual setup key",details);el("code",result.secret,details).style.overflowWrap="anywhere";
  const f=form(d,[["otp","Account holder’s 6-digit code","text"]],async ({otp})=>{
    const account=await api("/enroll/confirm",{...data,challenge:result.challenge,expires:result.expires,otp});
    d.close();await refresh();
    if(platform&&!data.reset)portalLinks(account);
    notice("Authenticator linked. Use the next code to sign in.");
  },data.reset?"Confirm replacement":platform?"Verify and create restaurant":"Verify and create staff");
  Object.assign(f.elements.otp,{inputMode:"numeric",maxLength:6,pattern:"[0-9]{6}"});
  btn(data.reset?"Close and leave access blocked":"Cancel",()=>d.close(),d);
}

function alertSound(message){if(!sound)return;try{const c=new AudioContext(),o=c.createOscillator(),g=c.createGain();o.connect(g);g.connect(c.destination);o.frequency.value=660;g.gain.value=.07;o.start();o.stop(c.currentTime+.2);o.onended=()=>c.close()}catch{}if(portal==="kitchen"&&message&&"speechSynthesis" in window){const u=new SpeechSynthesisUtterance(message);u.lang="en-IN";speechSynthesis.speak(u)}}
function trackAlerts(ids){const next=new Map(ids);if(seenAlerts){const fresh=[...next].filter(([id])=>!seenAlerts.has(id));if(fresh.length){const message=fresh.map(([,m])=>m).join(" · ");notice(message);alertSound(message)}}seenAlerts=next}
const isAdmin=()=>["OWNER","ADMIN"].includes(current.role), isPos=()=>["OWNER","ADMIN","POS"].includes(current.role), isWait=()=>["OWNER","ADMIN","WAITER","POS"].includes(current.role);
function tabs(){if(current.role==="SUPER_ADMIN")return ["Platform overview","Restaurants","Security"];if(current.role==="KITCHEN")return ["Kitchen","Security"];if(current.role==="WAITER")return ["Service","Orders","Tables","Security"];if(current.role==="POS")return ["POS","Orders","Service","Security"];return ["Overview","Orders","POS","Tables","Menu","Offers","Inventory","Service","Website","Reports","Settings",...(current.role==="OWNER"?["Staff","Subscription"]:[]),"Security"]}
async function boot(){clearTimer();if(qr){document.body.dataset.view="customer";if(!/^[a-f0-9]{64}$/.test(qr)){app.replaceChildren();el("p","Invalid table QR");return}await guest();return}if(slug){try{const r=await api("/public/restaurant?slug="+encodeURIComponent(slug));brand=r.name;document.title=brand+(portal?" | "+titleCase(portal):"");if(!portal){publicSite(r);return}if(portal==="team"){teamHome(r);return}}catch(e){app.replaceChildren();el("h2",e.message);return}}if(!portal&&!platform){document.body.dataset.view="landing";app.replaceChildren();const h=el("div",undefined,app);h.className="customer-hero";el("span","RESTAURANT MANAGEMENT",h).className="eyebrow";el("h1","TableFlow",h);el("p","Your digital dining experience, from table to kitchen.",h);el("p","Use the website or QR link provided by your restaurant.",h);return}try{current=await api("/me");if(staffId&&current.id!==staffId){login();return}if(!tab&&new URL(location.href).searchParams.get("tab")==="pos"&&tabs().includes("POS"))tab="POS";if(!tabs().includes(tab))tab=tabs()[0];await workspace()}catch(e){if(e.status===401||e.status===403)login();else{app.replaceChildren();el("p",e.message);btn("Retry",boot)}}}
async function workspace(){clearTimer();const gen=++generation;document.body.dataset.view="workspace";document.body.dataset.portal=platform?"platform":portal;app.replaceChildren();const shell=el("div",undefined,app);shell.className="workspace-shell";const main=el("div",undefined,shell);main.className="work-main";const top=el("div",undefined,main);top.className="work-top";sidebar(shell,top);const heading=el("div",undefined,top);el("small",platform?"PLATFORM MANAGEMENT":current.name,heading);el("h1",tabLabel(tab),heading);const user=el("div",undefined,top);if(!platform){const back=el("a","All workspaces",user);back.href="/r/"+slug+"/team";back.className="workspace-back";if(["kitchen","waiter"].includes(portal)){btn(sound?"Sound on":"Enable sound",()=>{sound=!sound;alertSound("");return workspace()},user)}if(portal==="kitchen")btn("Full screen",async()=>{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen()},user)}const body=el("div",undefined,main);body.className="work-body";body.dataset.tab=tab;try{await renderTab(body)}catch(e){if(gen===generation)el("p",e.message,body)}if(["Overview","Kitchen","Orders","Service","POS","Tables"].includes(tab)&&gen===generation){const refresh=async()=>{if(gen!==generation)return;try{if(!document.hidden&&!body.contains(document.activeElement)&&!document.querySelector("dialog[open]")){const next=document.createElement("div");await renderTab(next);if(gen===generation)body.replaceChildren(...next.childNodes)}}catch{}if(gen===generation)timer=setTimeout(refresh,15000)};timer=setTimeout(refresh,15000);try{socket=new WebSocket((location.protocol==="https:"?"wss:":"ws:")+"//"+location.host+"/api/live?portal="+encodeURIComponent(path));socket.onmessage=()=>{if(gen===generation){clearTimeout(timer);timer=setTimeout(refresh,350)}};socket.onclose=()=>{socket=null}}catch{}}}
const refresh=()=>workspace();
async function renderTab(body){if(tab==="Security"){const s=section(body,"Account security");line(s,"Google Authenticator","Enabled");if(!platform)el("p",current.role==="OWNER"?"Contact the Super Admin to replace your authenticator.":"Contact your restaurant owner to replace your authenticator.",s);return}
if(tab==="Subscription"){const s=section(body,"Subscription"),v=await api("/subscription");line(s,"Plan",v.plan);line(s,"State",v.state);line(s,"Trial expires",v.trial_until||"—");line(s,"Paid until",v.paid_until||"—");if(!v.enabled)el("p","Online subscription payments are not enabled. Contact the platform owner.",s);for(const [plan,amount] of Object.entries(v.prices)){const row=line(s,plan,money(amount)+" / 30 days");if(v.enabled)btn("Pay securely",async()=>{const result=await api("/subscription",{plan});location.assign(result.url)},row)}for(const o of v.history)line(s,o.plan+" · "+o.status,money(o.amount));return}if(tab==="Platform overview"){const rs=await api("/platform/restaurants");const grid=el("div",undefined,body);grid.className="metric-grid";for(const [label,n] of [["Restaurants",rs.length],["Active",rs.filter(r=>r.state==="ACTIVE").length],["Trial",rs.filter(r=>r.state==="TRIAL").length],["Suspended",rs.filter(r=>r.state==="SUSPENDED").length]]){const x=section(grid,label);icon(({Restaurants:"Store",Active:"CircleCheck",Trial:"Clock",Suspended:"Pause"})[label],x);el("strong",String(n),x).className="metric"}const s=section(body,"Recent restaurants");
btn("Add restaurant",onboard,s);
if(!rs.length)el("p","Your first restaurant will appear here.",s);
for(const r of rs.slice(0,5)){
  const row=line(s,r.name,r.plan);
  el("span",r.state,row).className="pill "+r.state.toLowerCase();
  btn("Team links",()=>portalLinks(r),row);
}
btn("All restaurants →",async()=>{tab="Restaurants";await workspace()},s).className="quiet";return}
if(tab==="Restaurants"){const list=await api("/platform/restaurants"),s=section(body,"Restaurant directory");btn("Add restaurant",onboard,s);
const filter=el("input",undefined,s);filter.type="search";filter.placeholder="Search by restaurant or owner";filter.setAttribute("aria-label",filter.placeholder);
const directory=el("div",undefined,s);directory.className="directory";
const empty=el("p","No matching restaurants",s);empty.hidden=true;
filter.oninput=()=>{let shown=0;for(const c of directory.children){c.hidden=!c.dataset.search.includes(filter.value.trim().toLowerCase());if(!c.hidden)shown++}empty.hidden=shown>0||!list.length};
if(!list.length)el("p","No restaurants registered yet.",s);for(const r of list){const x=section(directory,r.name);x.className="restaurant-card";x.dataset.search=[r.name,r.slug,r.owner_email].join(" ").toLowerCase();line(x,"Owner",r.owner_email||"Not assigned");line(x,"Subscription",r.plan+" · "+r.state);line(x,"Active accounts",String(r.active_staff));line(x,"Trial ends",new Date(r.trial_until).toLocaleDateString());if(r.owner_id)btn(r.owner_enrolled?"Replace owner authenticator":"Set up owner authenticator",()=>recover(r.owner_id,r.name+" · "+r.owner_email,r.owner_enrolled),x);btn("Website & team links",()=>portalLinks(r),x);btn("Manage subscription",()=>{const d=dialog(r.name);form(d,[["plan","Plan","select",r.plan,["STARTER","PRO","BUSINESS"]],["state","State","select",r.state,["TRIAL","ACTIVE","SUSPENDED"]]],async b=>{await api("/platform/restaurants",{id:r.id,...b},"PATCH");d.close();await refresh()},"Save changes")},x)}return}
if(tab==="Overview"){const [tables,orders,calls,inventory]=await Promise.all([api("/tables"),api("/orders"),api("/calls"),api("/inventory")]);const grid=el("div",undefined,body);grid.className="metric-grid";for(const [label,n,sub] of [["Active order value",money(orders.filter(o=>o.status!=="CANCELLED").reduce((n,o)=>n+Number(o.total_paise),0)),"Open dining sessions"],["Active orders",orders.filter(o=>!["SERVED","CANCELLED"].includes(o.status)).length,"In kitchen / ready"],["Service requests",calls.length,"Awaiting attention"],["Low stock",inventory.filter(i=>i.stock!==null&&i.stock<=5).length,"Items at 5 or fewer"]]){const x=section(grid,label);x.className="card stat";icon(({"Active order value":"CircleDollarSign","Active orders":"ClipboardList","Service requests":"ConciergeBell","Low stock":"TriangleAlert"})[label],x);el("strong",String(n),x).className="metric";el("small",sub,x)}const actions=el("div",undefined,body);actions.className="quick";
for(const [to,label,glyph] of [["Menu","Add dish","CirclePlus"],["POS","POS & Billing","ReceiptText"],["Website","Website","Globe"]]){
 const open=btn("",async()=>{tab=to;await workspace();if(to==="Menu")document.querySelector('.work-body input[name=name]')?.focus()},actions);
 icon(glyph,open,18);open.append(label);
}
const s=section(body,"Live table floor"),floor=el("div",undefined,s);floor.className="grid";if(!tables.length)el("p","Add a table to create its ordering QR.",floor);for(const t of tables){const c=section(floor,t.label);icon(t.session_id?"LockKeyhole":"Table2",c,18);c.className="card tabletile";el("span",t.session_id?"Locked":"Available",c).className="pill "+(t.session_id?"preparing":"ready");if(t.session_id)el("p",money(t.subtotal),c)}btn("Manage tables →",async()=>{tab="Tables";await workspace()},s);return}
if(tab==="Menu"){const s=section(body,"Menu management");el("p","Only this restaurant’s menu is updated. Hidden dishes stay off the customer menu.",s);for(const i of await api("/menu")){const x=line(s,i.name,money(i.price_paise)+(i.available?" · Available":" · Hidden"));btn("Edit dish",()=>{
  const d=dialog("Edit dish");
  form(d,[["name","Dish name","text",i.name],["price","Price (₹)","number",i.price_paise/100],["prep","Preparation time (minutes)","number",i.prep_minutes]],async b=>{
    await api("/menu",{id:i.id,name:b.name,price_paise:Math.round(Number(b.price)*100),prep_minutes:Number(b.prep)},"PATCH");
    d.close();await refresh();
  },"Save dish");
},x);btn(i.available?"Hide":"Show",async()=>{await api("/menu",{id:i.id,available:!i.available},"PATCH");await refresh()},x)}form(s,[["name","Dish name","text"],["price","Price (₹)","number"]],async b=>{await api("/menu",{name:b.name,price_paise:Math.round(Number(b.price)*100)});await refresh()},"Add dish");return}
if(tab==="Inventory"){const s=section(body,"Stock, price and preparation");for(const i of await api("/inventory")){const x=section(s,i.name);form(x,[["stock","Stock (blank = untracked)","number",i.stock??"",[],true],["price","Price (₹)","number",i.price_paise/100],["prep","Prep minutes","number",i.prep_minutes]],async b=>{await api("/inventory",{id:i.id,stock:b.stock===""?null:Number(b.stock),price_paise:Math.round(Number(b.price)*100),prep_minutes:Number(b.prep)},"PATCH");notice("Saved")},"Save")}return}
if(tab==="Tables"||tab==="POS"){const s=section(body,tab==="POS"?"POS & Billing":"Tables & QR");el("p","The first order locks a table to one device. Full payment or cancellation of all orders releases it.",s);const tables=await api("/tables");
const room=el("div",undefined,s);room.className="directory";
if(!tables.length)el("p","No tables yet.",room);
for(const t of tables){
 const x=section(room,t.label);
 const status=el("span",undefined,x);status.className="pill "+(t.session_id?"preparing":"ready");
 icon(t.session_id?"LockKeyhole":"Table2",status,14);status.append(t.session_id?"Locked":"Available");if(tab==="Tables"&&isAdmin()){const url=new URL("/r/"+current.slug,location.origin);url.searchParams.set("table",t.qr_token);const a=el("a","Open customer menu",x);a.href=url.href;a.target="_blank";a.rel="noopener noreferrer";btn("Print QR",()=>printQR(t.label,url.href),x)}if(t.session_id){line(x,"Dining subtotal",money(t.subtotal));if(isPos())btn(t.invoice_id?"View bill / collect":"Generate bill",()=>billDialog(t),x);if(isWait()&&!t.invoice_id)btn("Add sub-order",()=>suborder(t),x)}}if(tab==="Tables"&&isAdmin()){
 const add=btn("Add table",()=>{
   const d=dialog("Add table");
   form(d,[["label","Table label","text"]],async b=>{await api("/tables",b);d.close();await refresh()},"Create table");
 },s);
 s.insertBefore(add,room);
}return}
if(tab==="Kitchen"||tab==="Orders"){const s=section(body,tab==="Kitchen"?"Kitchen queue":"Active orders");const orders=await api("/orders");if(portal==="kitchen")trackAlerts(orders.filter(o=>o.status==="RECEIVED").map(o=>[o.id,o.label+" · New order"]));if(portal==="waiter")trackAlerts(orders.filter(o=>o.status==="READY").map(o=>[o.id,o.label+" · Ready to serve"]));const lanes=el("div",undefined,s);lanes.className="lanes";for(const state of ["RECEIVED","PREPARING","READY",...(tab==="Orders"?["SERVED","CANCELLED"]:[])]){const lane=section(lanes,(state==="RECEIVED"?"Upcoming":titleCase(state.toLowerCase()))+" · "+orders.filter(o=>o.status===state).length);lane.className="lane";lane.dataset.state=state;if(!orders.some(o=>o.status===state))el("p","No orders",lane);for(const o of orders.filter(o=>o.status===state)){const x=section(lane,o.label);x.className="ticket";el("span","Order #"+o.id.slice(0,8),x).className="ticket-order";el("span",state,x).className="pill "+state.toLowerCase();el("small",o.parent_id?"Sub-order · "+o.source:o.source,x);for(const i of o.items)el("p",i.qty+" × "+i.name+(i.note?" · "+i.note:""),x);const kitchen=["OWNER","ADMIN","KITCHEN"].includes(current.role);const next={RECEIVED:"PREPARING",PREPARING:"READY",READY:"SERVED"}[state];if(next&&((next==="SERVED"&&isWait())||(next!=="SERVED"&&kitchen)))btn(next==="PREPARING"?"Start preparation":next==="READY"?"Mark ready":"Mark served",async()=>{await api("/orders",{id:o.id,expected:state,next},"PATCH");await refresh()},x);if(state==="RECEIVED"&&kitchen)btn("Cancel",async()=>{if(confirm("Cancel this order?")){await api("/orders",{id:o.id,expected:state,next:"CANCELLED"},"PATCH");await refresh()}},x)}}return}
if(tab==="Service"){const s=section(body,"Waiter and bill requests");const calls=await api("/calls");if(portal==="waiter")trackAlerts(calls.map(c=>[c.id,c.label+" · "+c.kind+" requested"]));if(!calls.length){const empty=el("div",undefined,s);empty.className="empty";icon("ConciergeBell",empty,40);el("h3","All caught up",empty);el("p","New table requests will appear here.",empty)}for(const c of calls){const x=line(s,c.label,c.kind);btn("Resolve",async()=>{await api("/calls",{id:c.id},"PATCH");await refresh()},x)}return}
if(tab==="Offers"){const s=section(body,"Discounts & vouchers");const edit=(p,o={})=>form(p,[["name","Offer name","text",o.name||""],["code","Voucher code (blank = public)","text",o.code||"",[],true],["percent","Discount %","number",o.bps?o.bps/100:""],["min","Minimum subtotal (₹)","number",(o.min_paise||0)/100],["active","Status","select",o.active===false?"Disabled":"Active",["Active","Disabled"]]],async b=>{await api("/offers",{...(o.id?{id:o.id}:{}),name:b.name,code:b.code,bps:Math.round(Number(b.percent)*100),min_paise:Math.round(Number(b.min)*100),active:b.active==="Active"},o.id?"PATCH":"POST");await refresh()},"Save offer");for(const o of await api("/offers"))edit(section(s,o.name),o);edit(section(s,"New offer"));return}
if(tab==="Website")return editSite(body);
if(tab==="Settings"){const s=section(body,"Billing settings"),v=await api("/settings");form(s,[["tax","Configured GST %","number",v.tax_bps/100],["gstin","GSTIN","text",v.gstin,[],true],["upi","UPI ID","text",v.upi_id,[],true]],async b=>{await api("/settings",{tax_bps:Math.round(Number(b.tax)*100),gstin:b.gstin,upi_id:b.upi},"PATCH");notice("Settings saved")},"Save");return}
if(tab==="Staff"){const s=section(body,"Staff accounts");for(const a of await api("/staff")){const x=line(s,a.email,a.role+" · "+(a.active?"Active":"Disabled"));if(a.role!=="OWNER"&&a.active){staffLink(x,a);btn(a.enrolled?"Replace authenticator":"Set up authenticator",()=>recover(a.id,a.email,a.enrolled),x)}if(a.role!=="OWNER")btn(a.active?"Disable":"Enable",async()=>{await api("/staff",{id:a.id,active:!a.active},"PATCH");await refresh()},x)}form(s,[["email","Staff email","email"],["role","Role","select","KITCHEN",["ADMIN","KITCHEN","WAITER"]]],async b=>{const d=dialog("Set up staff");try{await enroll(b,d)}catch(e){d.close();throw e}},"Set up staff authenticator");return}
if(tab==="Reports"){const s=section(body,"Daily sales report");const day=new Intl.DateTimeFormat("en-CA",{timeZone:"Asia/Kolkata",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date());const out=el("div",undefined,s);async function report(date){const r=await api("/report?date="+encodeURIComponent(date));out.replaceChildren();el("h2",r.date,out);line(out,"Orders",String(r.orders.length)+(r.truncated?"+":""));line(out,"Order value",money(r.order_value));line(out,"Actual collected",money(r.collected));for(const p of r.payments)line(out,p.method,money(p.amount));for(const o of r.orders)line(out,o.label+" · "+o.status+" · "+o.id.slice(0,8),money(o.total_paise));btn("Print / Save as PDF",()=>printSection(out),out)}form(s,[["date","Date","date",day]],b=>report(b.date),"View report");await report(day);return}}
function portalLinks(r){const d=dialog(r.name+" · Website and portals");for(const [label,suffix] of [["Restaurant website",""],["Team access","/team"],["Admin","/admin"],["Kitchen","/kitchen"],["Waiter","/waiter"]]){const url=location.origin+"/r/"+r.slug+suffix,x=section(d,label),link=el("a",url,x);link.href=url;link.target="_blank";link.rel="noopener noreferrer";btn("Copy link",async()=>{await navigator.clipboard.writeText(url);notice("Link copied")},x)}}
function onboard(){const d=dialog("Register restaurant"),f=form(d,[["name","Restaurant name","text"],["slug","Website address (auto generated)","text"],["email","Owner email","email"],["plan","Subscription plan","select","STARTER",["STARTER","PRO","BUSINESS"]]],async b=>{await enroll(b,d)},"Set up owner authenticator");let edited=false;f.elements.slug.oninput=()=>edited=true;f.elements.name.oninput=()=>{if(!edited)f.elements.slug.value=f.elements.name.value.normalize("NFKD").replace(/[\u0300-\u036f]/g,"").toLowerCase().replace(/[^a-z0-9]+/g,"-").replace(/^-+|-+$/g,"").slice(0,40).replace(/-+$/g,"")};}
function dialog(title){document.querySelector("dialog")?.remove();const d=el("dialog",undefined,document.body);el("h2",title,d);btn("Close",()=>d.close(),d);d.addEventListener("close",()=>d.remove());d.showModal();return d}
async function printQR(label,url){const {default:QRCode}=await import("/qr.js");const d=dialog("Table QR · "+label);const canvas=el("canvas",undefined,d);await QRCode.toCanvas(canvas,url,{width:260,margin:3});el("p",url,d);btn("Print QR",()=>printSection(d),d)}
function printSection(s){document.querySelectorAll(".print-target").forEach(x=>x.classList.remove("print-target"));s.classList.add("print-target");document.body.classList.add("printing");try{window.print()}finally{document.body.classList.remove("printing");s.classList.remove("print-target")}}
async function suborder(t){const d=dialog("Sub-order · "+t.label),menu=(await api("/menu")).filter(i=>i.available),rid=crypto.randomUUID();if(!menu.length){el("p","No available dishes",d);return}form(d,[["id","Dish","select",menu[0].id,menu.map(i=>({value:i.id,label:i.name+" · "+money(i.price_paise)}))],["qty","Quantity","number",1],["note","Instructions","text","",[],true]],async b=>{await api("/suborders",{table_id:t.id,session_id:t.session_id,request_id:rid,items:[{id:b.id,qty:Number(b.qty),note:b.note}]});d.close();await refresh()},"Send to kitchen")}
function receipt(parent,b){el("h2",b.seller_name||"Invoice",parent);el("p","Invoice "+b.id+(b.gstin?" · GSTIN "+b.gstin:""),parent);for(const i of b.items||[])line(parent,i.qty+" × "+i.name,money(i.qty*i.price_paise));line(parent,"Subtotal",money(b.subtotal));line(parent,(b.offer_name||"Offer discount")+(b.voucher_code?" · "+b.voucher_code:""),"−"+money(b.offer_discount));line(parent,"Additional discount","−"+money(b.extra_discount));line(parent,"Tax ("+b.tax_bps/100+"%)",money(b.tax));line(parent,"Final payable",money(b.total));for(const p of b.payments||[])line(parent,p.method+(p.reference?" · "+p.reference:""),money(p.amount));line(parent,"Paid",money(b.paid));line(parent,"Balance",money(Number(b.total)-Number(b.paid)))}
function quote(sub,offer,tax,extra=0){const discount=offer&&sub>=Number(offer.min_paise||0)?Math.round(sub*Number(offer.bps||0)/10000):0;const x=Math.round((sub-discount)*extra/10000),net=sub-discount-x,gst=Math.round(net*Number(tax||0)/10000);return {discount,extra:x,net,gst,total:net+gst}}
function breakup(parent,sub,offer,tax,extra=0){const q=quote(sub,offer,tax,extra);parent.replaceChildren();line(parent,"Subtotal",money(sub));line(parent,(offer?.name||offer?.offer_name||"Offer discount"),"−"+money(q.discount));if(extra)line(parent,"Additional discount","−"+money(q.extra));line(parent,"After discounts",money(q.net));line(parent,"Estimated GST ("+Number(tax||0)/100+"%)",money(q.gst));line(parent,"Estimated payable",money(q.total));return q}
async function billDialog(t){const b=await api("/bill?session="+t.session_id),d=dialog("Billing · "+t.label);if(b.preview){const out=el("div",undefined,d),f=form(d,[["extra","Additional discount % (optional)","number",0]],async v=>{await api("/bill",{table_id:t.id,session_id:t.session_id,expected_subtotal:Number(b.subtotal),extra_bps:Math.round(Number(v.extra)*100)});d.close();await billDialog(t);await refresh()},"Generate bill");const render=()=>breakup(out,Number(b.subtotal),b,b.tax_bps,Math.min(9999,Math.max(0,Math.round(Number(f.elements.extra.value)*100)||0)));f.elements.extra.min=0;f.elements.extra.max=99.99;f.elements.extra.oninput=render;render();return}const block=el("div",undefined,d);receipt(block,b);btn("Print / Save PDF",()=>printSection(block),d);const due=Number(b.total)-Number(b.paid);if(due>0){let request=crypto.randomUUID();form(d,[["amount","Received amount (₹)","number",due/100],["method","Method","select","CASH",["CASH","UPI","CARD"]],["reference","UPI/card reference","text","",[],true]],async v=>{if(!confirm("Confirm funds were actually received?"))return;const result=await api("/payments",{invoice_id:b.id,request_id:request,amount:Math.round(Number(v.amount)*100),method:v.method,reference:v.reference,confirmed:true});notice(result.settled?"Paid · table released":"Partial payment recorded");d.close();await billDialog(t);await refresh()},"Record received payment")}}
const gp=(suffix="")=>"/guest/"+qr+suffix;
async function guest(){clearTimer();const gen=++generation;try{guestData=await api(gp());renderGuest();if(guestData.status==="OPEN"||guestData.status==="NEW"){const tick=async()=>{if(gen!==generation)return;try{if(!document.hidden&&!app.contains(document.activeElement)&&!document.querySelector("dialog[open]")){guestData=await api(gp());renderGuest()}}catch(e){if(e.status===423){locked();return}}if(gen===generation)timer=setTimeout(tick,15000)};timer=setTimeout(tick,15000)}}catch(e){if(e.status===423)return locked();app.replaceChildren();el("h2",e.message);btn("Refresh",guest)}}
function renderGuest(){const d=guestData;app.replaceChildren();document.body.dataset.view="customer";restaurantLogo(app,d.restaurant);el("p",d.table+" · "+(d.status==="OPEN"?"Locked to this device":d.status==="NEW"?"Ready to order":d.status)).className="pill";if(d.bill){const s=section(app,d.status==="CLOSED"?"Thank you!":"Your final bill");receipt(s,d.bill);btn("Print / Save PDF",()=>printSection(s),s)}if(d.status==="CLOSED"||d.status==="CANCELLED"){cart.clear();orderRequest=null;btn("Start new dining session",async()=>{await api(gp("/reset"),{});await guest()});return}if(d.orders.length){const s=section(app,"My orders");for(const o of d.orders){const x=section(s,"#"+o.id.slice(0,8)+" · "+o.status);for(const i of o.items)line(x,i.qty+" × "+i.name,money(i.qty*i.price_paise));if(o.status==="RECEIVED"&&!d.bill)btn("Cancel order",async()=>{if(confirm("Cancel order?")){await api(gp("/cancel"),{id:o.id});await guest()}},x)}btn("Call waiter",async()=>{await api(gp("/call"),{kind:"WAITER"});notice("Waiter requested")},s);btn("Request bill",async()=>{await api(gp("/call"),{kind:"BILL"});notice("Bill requested")},s)}if(d.bill)return;const s=section(app,"Explore the menu");const search=el("input",undefined,s);search.placeholder="Search dishes, drinks...";search.className="search";const grid=el("div",undefined,s);grid.className="menu-grid";search.oninput=()=>{for(const c of grid.children)c.hidden=!c.dataset.name.includes(search.value.toLowerCase())};for(const i of d.menu){const x=section(grid,undefined);x.className="card food";x.dataset.name=i.name.toLowerCase();const art=el("div",undefined,x);art.className="foodart";icon("CookingPot",art,24);const bdy=el("div",undefined,x);bdy.className="foodbody";el("h3",i.name,bdy);el("p",money(i.price_paise),bdy).className="price";const counter=el("span",String(cart.get(i.id)?.qty||0),bdy);const adjust=n=>{const old=cart.get(i.id)||{qty:0,note:""},q=Math.min(i.stock??50,50,Math.max(0,old.qty+n));if(q)cart.set(i.id,{...old,qty:q});else cart.delete(i.id);orderRequest=null;counter.textContent=q;renderCheckout()};btn("−",()=>adjust(-1),bdy);btn("+",()=>adjust(1),bdy)}const out=el("div",undefined,app);out.id="checkout";renderCheckout()}
function renderCheckout(){const d=guestData,out=document.querySelector("#checkout");if(!out)return;out.replaceChildren();const s=section(out,"Review order & payment breakup");let subtotal=0;for(const [id,x] of cart){const i=d.menu.find(i=>i.id===id);if(!i){cart.delete(id);continue}subtotal+=i.price_paise*x.qty;line(s,x.qty+" × "+i.name,money(i.price_paise*x.qty));const note=el("input",undefined,s);note.placeholder="Special instructions";note.value=x.note;note.maxLength=300;note.oninput=()=>{x.note=note.value;orderRequest=null}}const existing=d.orders.filter(o=>o.status!=="CANCELLED").reduce((sum,o)=>sum+Number(o.total_paise),0);line(s,"Previously ordered",money(existing));line(s,"Current cart",money(subtotal));const q=el("div",undefined,s);breakup(q,existing+subtotal,d.offer,d.tax_bps);el("small","Estimate for the entire dining session. Staff discounts and final tax may change.",s);
if(d.status==="OPEN"){for(const o of d.offers)btn("Apply "+o.name,async()=>{await api(gp("/offer"),{id:o.id});await guest()},s);form(s,[["code","Voucher code","text"]],async b=>{await api(gp("/offer"),{code:b.code});await guest()},"Apply voucher");if(d.offer)btn("Remove offer",async()=>{await api(gp("/offer"),{});await guest()},s)}else el("p","You can apply dining offers after your first order.",s);
if(cart.size)btn("Place order",async()=>{orderRequest||=crypto.randomUUID();await api(gp("/order"),{request_id:orderRequest,items:Array.from(cart,([id,x])=>({id,...x}))});cart.clear();orderRequest=null;notice("Order sent to kitchen");await guest()},s)}
boot().catch(e=>{app.replaceChildren();el("h2","Unable to load workspace");el("p",e.message);btn("Retry",()=>location.reload())});
