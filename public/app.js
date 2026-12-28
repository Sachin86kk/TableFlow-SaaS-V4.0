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
const navIcons={"Online orders":"ReceiptText",Website:"Globe","Platform overview":"LayoutGrid",Restaurants:"Store",Overview:"LayoutGrid",Menu:"BookOpen",Inventory:"Package",Tables:"Table2",Orders:"ClipboardList",Kitchen:"ChefHat",Service:"ConciergeBell",POS:"ReceiptText",Offers:"Percent",Reports:"ChartColumn",Settings:"Settings",Staff:"Users",Subscription:"CreditCard",Security:"ShieldCheck"};
function tabIcon(area,rid,logoId){
  const link=document.querySelector("#favicon");
  if(logoId&&rid&&["home","order","guest","team"].includes(area)){
    link.removeAttribute("type");link.href=photoUrl(rid,logoId);return;
  }
  const [symbol,bg,fg]=({
    admin:["LayoutGrid","#a53e15","#fff3db"],kitchen:["ChefHat","#1e1c21","#ffcd66"],
    waiter:["ConciergeBell","#155abb","white"],platform:["ShieldCheck","#17352e","#ffda8d"],
    home:["Store","#144d3d","white"],team:["Users","#164a42","white"],
    order:["ReceiptText","#147749","white"],guest:["Utensils","#144d3d","#ffda8d"],
    pos:["CreditCard","#743a20","white"]
  })[area]||["ConciergeBell","#103b31","#f0cc87"];
  const svg=icon(symbol,document.createDocumentFragment(),64);
  svg.setAttribute("stroke",fg);svg.setAttribute("stroke-width","2.1");svg.setAttribute("viewBox","-4 -4 32 32");
  const rect=document.createElementNS(svg.namespaceURI,"rect");
  for(const [k,v] of Object.entries({x:-4,y:-4,width:32,height:32,rx:8,fill:bg,stroke:"none"}))rect.setAttribute(k,v);
  svg.prepend(rect);
  link.type="image/svg+xml";link.href="data:image/svg+xml,"+encodeURIComponent(new XMLSerializer().serializeToString(svg));
}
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
  clearTimer();tabIcon(platform?"platform":portal);document.title=(platform?"Super Admin":titleCase(portal))+" sign in · "+brand;document.body.dataset.view="login";app.replaceChildren();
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
  let closing;
  function dismiss(){
    if(closing)return closing;
    if(!drawer.open)return;
    drawer.classList.add("leaving");
    closing=new Promise(resolve=>setTimeout(()=>{
      drawer.close();drawer.classList.remove("leaving");closing=null;resolve();
    },matchMedia("(prefers-reduced-motion: reduce)").matches?0:180));
    return closing;
  }
  drawer.oncancel=e=>{e.preventDefault();dismiss()};
  let touch;
  drawer.addEventListener("touchstart",e=>touch=e.touches[0],{passive:true});
  drawer.addEventListener("touchend",e=>{
    const t=e.changedTouches[0];
    if(touch&&touch.clientX-t.clientX>70&&Math.abs(t.clientY-touch.clientY)<45)dismiss();
  },{passive:true});
  const close=btn("Close",dismiss,side);close.className="dismiss";icon("X",close,18);
  drawer.onclose=()=>shell.prepend(side);
  drawer.onclick=e=>{if(e.target===drawer)dismiss()};
  const trigger=btn("",()=>{drawer.append(side);drawer.showModal();close.focus()},top);
  trigger.setAttribute("aria-label","Open navigation");trigger.className="trigger";icon("Menu",trigger,22);
  for(const t of tabs()){
    const b=btn("",async()=>{if(drawer.open)await dismiss();tab=t;await workspace()},nav);
    icon(navIcons[t],b,19);el("span",tabLabel(t),b);
    if(t===tab){b.className="selected";b.setAttribute("aria-current","page")}
  }
  const account=el("div",undefined,side);account.className="account";
  el("small",current.email,account);
  const out=btn("",async()=>{await api("/logout",{});current=null;login()},account);
  icon("LogOut",out,17);out.append("Sign out");
}
function locked(){
  document.querySelector(".dine-dialog")?.remove();document.body.dataset.view="customer";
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
function publicSite(r,dining=null){
  const w=r.website||{},base="/r/"+slug;
  document.body.dataset.view="site";app.replaceChildren();
  const site=el("div");site.className="site";site.dataset.palette=w.theme||"Forest";
  const header=el("div",undefined,site);header.className="site-header";
  if(dining){site.classList.add("dine-site");site.id="table-site"}
  const logo=linkTo(header,r.name,dining?"#table-site":base,"Utensils");logo.className="site-logo";
  if(r.logo_id){logo.querySelector("svg").remove();logo.prepend(imageAt(logo,r.id,r.logo_id,"store-logo"))}
  if(dining){
    const badge=el("strong",undefined,header);badge.className="table-label";
    icon("Table2",badge,18);badge.append(dining.table);
  }else{
    const nav=el("nav",undefined,header);
    linkTo(nav,"Visit us","#visit");
    linkTo(nav,"Team sign in",base+"/team","LockKeyhole");
  }
  const cover=el("div",undefined,site);cover.className="cover";
  const photo=el("img",undefined,cover);photo.alt="";photo.fetchPriority="high";photo.src=r.cover_id?photoUrl(r.id,r.cover_id):w.cover==="Kitchen"?"/kitchen.webp":"/dining.webp";
  const text=el("div",undefined,cover);
  el("small",dining?"DINE IN · "+dining.table:"WELCOME TO",text);el("h1",r.name,text);
  let content;
  if(dining){
    const ended=["CLOSED","CANCELLED"].includes(dining.status);
    el("p",w.tagline||"Welcome! Choose your dishes and we’ll bring them to your table.",text);
    if(dining.bill)linkTo(text,ended?"View receipt":"View bill","#table-bill","ReceiptText").className="order-link";
    else if(!ended){
      linkTo(text,"View menu","#table-menu","Utensils").className="order-link";
      if(dining.orders.length)linkTo(text,"My orders","#table-orders","ReceiptText");
    }
    content=el("div",undefined,site);content.className="dine-content";
    if(dining.status==="OPEN")el("p","This table is locked to your device.",content).className="pill";
    if(dining.status==="CANCELLED")el("h2","Dining session cancelled",content);
  }else{
    el("p",w.tagline||"Take a seat. Order from your table and follow every dish from kitchen to table.",text);
    if(w.ordering!=="Paused")linkTo(text,"Order online",base+"/order","ReceiptText").className="order-link";
    const scan=btn("Scan table QR",scanTable,text);scan.prepend(icon("ScanLine",scan,21));
    if(w.phone)linkTo(text,"Call us","tel:"+w.phone.replace(/[^+0-9]/g,""),"Phone");
  }
  const visit=el("div",undefined,site);visit.id="visit";
  if(w.about){el("h2","Our story",visit);el("p",w.about,visit)}
  const details=el("div",undefined,visit);details.className="visit-grid";
  const info=(glyph,title,value)=>{
    const box=el("div",undefined,details);icon(glyph,box,25);el("h3",title,box);el("p",value,box);return box;
  };
  if(w.address)linkTo(info("MapPin","Find us",w.address),"Get directions","https://www.google.com/maps/search/?api=1&query="+encodeURIComponent(r.name+" "+w.address),"ArrowUpRight");
  if(w.hours)info("Clock","Opening hours",w.hours);
  if(w.phone)linkTo(info("Phone","Contact us","Call the restaurant directly."),w.phone,"tel:"+w.phone.replace(/[^+0-9]/g,""));
  if(!details.children.length&&dining){
    details.remove();if(!w.about)visit.remove();
  }else if(!details.children.length){
    info("QrCode","Scan at your table","Use the QR on your table to open the menu.");
    info("CookingPot","Order together","Add dishes for everyone from the same phone.");
    info("ConciergeBell","Table service","Follow your order, call a waiter or request the bill.");
  }
  const footer=el("div",undefined,site);footer.className="site-footer";el("strong",r.name,footer);
  if(dining){linkTo(footer,"Back to top","#table-site");return content}
  linkTo(footer,"Team sign in",base+"/team","LockKeyhole");
}
async function editSite(body){
  const w=await api("/website"),s=section(body,"Your restaurant website");
  el("p","Logo and cover uploads go live immediately. Save the form below to publish other changes.",s);
  const link=linkTo(s,"Open website","/r/"+slug,"ExternalLink");link.target="_blank";link.rel="noopener";
  btn("Copy link",async()=>{await navigator.clipboard.writeText(link.href);notice("Website link copied")},s).className="quiet";
  const gallery=el("div",undefined,s);gallery.className="gallery";
  uploadControl(gallery,"logo",w.logo_id,"logo");uploadControl(gallery,"cover",w.cover_id,"cover photo");
  linkTo(s,"Online ordering page","/r/"+slug+"/order","ExternalLink");
  const f=form(s,[["tagline","Welcome message","text",w.tagline],["about","Our story","text",w.about],["hours","Opening hours","text",w.hours],["address","Address","text",w.address],["phone","Public phone","tel",w.phone]].map(row=>[...row,[],true]).concat([
    ["ordering","Online orders","select",w.ordering,["Pickup","Pickup and delivery","Paused"]],["theme","Colour palette","select",w.theme,["Forest","Spice","Midnight"]],["cover","Cover image","select",w.cover,["Dining room","Kitchen"]]
  ]),async b=>{await api("/website",b,"PATCH");notice("Website updated")},"Save website");
  for(const [field,length] of Object.entries({tagline:90,about:480,hours:140,address:240,phone:25}))f.elements[field].maxLength=length;
}

const app=document.querySelector("#app"), money=n=>"₹"+(Number(n||0)/100).toFixed(2);
const qr=new URL(location.href).searchParams.get("table"), path=location.pathname.replace(/\/$/,"")||"/",route=path.match(/^\/r\/([a-z0-9][a-z0-9-]{2,39})(?:\/(admin|kitchen|waiter|team|order))?$/),slug=route?.[1],portal=route?.[2],platform=path==="/super-admin";let brand="TableFlow",sound=false,seenAlerts=null;document.body.dataset.theme=platform?"platform":"restaurant";document.body.dataset.workspace=qr?"guest":portal||"home";const titleCase=s=>s.charAt(0).toUpperCase()+s.slice(1);
let socket=null;let current=null,tab="",generation=0,timer=null,cart=new Map(),orderRequest=null,guestData=null;
function el(tag,text,parent=app){const e=document.createElement(tag);if(text!==undefined)e.textContent=text;parent.append(e);return e}
function btn(text,fn,parent=app){const b=el("button",text,parent);if(/^(Add |Create |Register |New )/.test(text))b.prepend(icon("Plus",b,17));b.type="button";b.onclick=async()=>{b.disabled=true;try{await fn()}catch(e){notice(e.message)}finally{b.disabled=false}};return b}
function notice(text){let n=document.querySelector("#notice");if(!n){n=el("div","",document.body);n.id="notice";n.setAttribute("role","status")}n.textContent=text;clearTimeout(n._t);n._t=setTimeout(()=>n.remove(),4500)}
async function api(path,body,method){const r=await fetch("/api"+path,{method:method||(body===undefined?"GET":"POST"),headers:{"Content-Type":"application/json","X-TableFlow-Portal":location.pathname.replace(/\/$/,"")||"/"},cache:"no-store",...(body===undefined?{}:{body:JSON.stringify(body)})});let j;try{j=await r.json()}catch{const e=Error("API returned an unexpected response. Check the deployed Worker version.");e.status=r.status;throw e}if(!r.ok){if(qr&&path.startsWith("/guest/")&&(r.status===423||j.error==="Table already booked"))locked();const e=Error(j.error||"Request failed");e.status=r.status;throw e}return j}
function form(parent,fields,action,label){const f=el("form",undefined,parent);for(const field of fields){const [name,title,type,value="",opts=[],optional=false]=field;const l=el("label",title,f),x=el(type==="select"?"select":"input",undefined,l);x.name=name;x.required=!optional;if(type==="select"){for(const v of opts){const o=el("option",typeof v==="string"?v:v.label,x);o.value=typeof v==="string"?v:v.value}}else{x.type=type;if(type==="number")x.step="any";if(type==="number")x.step="0.01";if(type==="password"){x.minLength=12;x.maxLength=128;x.autocomplete=label==="Sign in"?"current-password":"new-password"}}x.value=value}const b=el("button",label,f);b.type="submit";if(/^(Add |Create )/.test(label))b.prepend(icon("Plus",b,17));const err=el("p","",f);err.className="error";f.onsubmit=async e=>{e.preventDefault();if(b.disabled)return;b.disabled=true;err.textContent="";try{await action(Object.fromEntries(new FormData(f)))}catch(e){err.textContent=e.message}finally{b.disabled=false}};if(label!=="Sign in"&&(f.elements.otp||f.elements.actorOtp))digitBoxes(f);return f}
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
function tabs(){if(current.role==="SUPER_ADMIN")return ["Platform overview","Restaurants","Security"];if(current.role==="KITCHEN")return ["Kitchen","Online orders","Security"];if(current.role==="WAITER")return ["Service","Orders","Tables","Security"];if(current.role==="POS")return ["POS","Online orders","Orders","Service","Security"];return ["Overview","Orders","Online orders","POS","Tables","Menu","Offers","Inventory","Service","Website","Reports","Settings",...(current.role==="OWNER"?["Staff","Subscription"]:[]),"Security"]}
async function boot(){clearTimer();if(qr){document.body.dataset.view="customer";if(!/^[a-f0-9]{64}$/.test(qr)){app.replaceChildren();el("p","Invalid table QR");return}await guest();return}if(portal==="order"){storePage(await api("/store/"+slug));return}
const session=(platform||portal&&portal!=="team")?api("/me").then(user=>({user}),error=>({error})):null;
if(slug){try{const r=await api("/public/restaurant?slug="+encodeURIComponent(slug));brand=r.name;tabIcon(portal||"home",r.id,r.logo_id);document.title=brand+(portal?" | "+titleCase(portal):"");if(!portal){publicSite(r);return}if(portal==="team"){teamHome(r);return}}catch(e){app.replaceChildren();el("h2",e.message);return}}if(!portal&&!platform){document.body.dataset.view="landing";app.replaceChildren();const h=el("div",undefined,app);h.className="customer-hero";el("span","RESTAURANT MANAGEMENT",h).className="eyebrow";el("h1","TableFlow",h);el("p","Your digital dining experience, from table to kitchen.",h);el("p","Use the website or QR link provided by your restaurant.",h);return}try{const result=await session;if(result.error)throw result.error;current=result.user;if(staffId&&current.id!==staffId){login();return}if(!tab&&new URL(location.href).searchParams.get("tab")==="pos"&&tabs().includes("POS"))tab="POS";if(!tabs().includes(tab))tab=tabs()[0];await workspace()}catch(e){if(e.status===401||e.status===403)login();else{app.replaceChildren();el("p",e.message);btn("Retry",boot)}}}
async function workspace(){clearTimer();tabIcon(platform?"platform":tab==="POS"?"pos":portal);document.title=tabLabel(tab)+" · "+(platform?"TableFlow HQ":current.name);const gen=++generation;document.body.dataset.view="workspace";document.body.dataset.portal=platform?"platform":portal;app.replaceChildren();const shell=el("div",undefined,app);shell.className="workspace-shell";const main=el("div",undefined,shell);main.className="work-main";const top=el("div",undefined,main);top.className="work-top";sidebar(shell,top);const heading=el("div",undefined,top);el("small",platform?"PLATFORM MANAGEMENT":current.name,heading);el("h1",tabLabel(tab),heading);const user=el("div",undefined,top);if(!platform){const back=el("a","All workspaces",user);back.href="/r/"+slug+"/team";back.className="workspace-back";if(["kitchen","waiter"].includes(portal)){btn(sound?"Sound on":"Enable sound",()=>{sound=!sound;alertSound("");return workspace()},user)}if(portal==="kitchen")btn("Full screen",async()=>{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen()},user)}const body=el("div",undefined,main);body.className="work-body";body.dataset.tab=tab;try{await renderTab(body)}catch(e){if(gen===generation)el("p",e.message,body)}if(["Overview","Online orders","Kitchen","Orders","Service","POS","Tables"].includes(tab)&&gen===generation){const refresh=async()=>{if(gen!==generation)return;try{if(!document.hidden&&!body.contains(document.activeElement)&&!document.querySelector("dialog[open]")){const next=document.createElement("div");await renderTab(next);if(gen===generation)body.replaceChildren(...next.childNodes)}}catch{}if(gen===generation)timer=setTimeout(refresh,15000)};timer=setTimeout(refresh,15000);try{socket=new WebSocket((location.protocol==="https:"?"wss:":"ws:")+"//"+location.host+"/api/live?portal="+encodeURIComponent(path));socket.onmessage=()=>{if(gen===generation){clearTimeout(timer);timer=setTimeout(refresh,350)}};socket.onclose=()=>{socket=null}}catch{}}}
const refresh=()=>workspace();
async function renderTab(body){if(tab==="Online orders")return webQueue(body);if(tab==="Security"){const s=section(body,"Account security");line(s,"Google Authenticator","Enabled");if(!platform)el("p",current.role==="OWNER"?"Contact the Super Admin to replace your authenticator.":"Contact your restaurant owner to replace your authenticator.",s);return}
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
if(tab==="Overview"){const {tables,stats}=await api("/overview");
const grid=el("div",undefined,body);grid.className="metric-grid";
for(const [label,n,sub] of [["Active order value",money(tables.reduce((sum,t)=>sum+Number(t.subtotal),0)),"Open dining sessions"],["Active orders",Number(stats.active)+Number(stats.online),stats.online+" online"],["Service requests",stats.calls,"Awaiting attention"],["Low stock",stats.low,"Items at 5 or fewer"]]){const x=section(grid,label);x.className="card stat";icon(({"Active order value":"CircleDollarSign","Active orders":"ClipboardList","Service requests":"ConciergeBell","Low stock":"TriangleAlert"})[label],x);el("strong",String(n),x).className="metric";el("small",sub,x)}const actions=el("div",undefined,body);actions.className="quick";
for(const [to,label,glyph] of [["Menu","Add dish","CirclePlus"],["POS","POS & Billing","ReceiptText"],["Website","Website","Globe"]]){
 const open=btn("",async()=>{tab=to;await workspace();if(to==="Menu")document.querySelector('.work-body input[name=name]')?.focus()},actions);
 icon(glyph,open,18);open.append(label);
}
const s=section(body,"Live table floor"),floor=el("div",undefined,s);floor.className="grid";if(!tables.length)el("p","Add a table to create its ordering QR.",floor);for(const t of tables){const c=section(floor,t.label);el("small",t.branch+" · "+t.seats+" seats",c);icon(t.session_id?"LockKeyhole":"Table2",c,18);c.className="card tabletile";el("span",!t.enabled?"Disabled":t.session_id?"Locked":t.cart_held?"Cart active":"Available",c).className="pill "+(t.session_id||t.cart_held?"preparing":"ready");if(t.session_id)el("p",money(t.subtotal),c)}btn("Manage tables →",async()=>{tab="Tables";await workspace()},s);return}
if(tab==="Menu"){const s=section(body,"Menu management");el("p","Only this restaurant’s menu is updated. Hidden dishes stay off the customer menu.",s);for(const i of await api("/menu")){const x=line(s,i.name,money(i.price_paise)+(i.available?" · Available":" · Hidden"));uploadControl(x,i.id,i.photo_id,"photo");btn("Edit dish",()=>{
  const d=dialog("Edit dish");
  form(d,[["name","Dish name","text",i.name],["spice","Spice / menu notes","text",i.spice||"",[],true],["price","Price (₹)","number",i.price_paise/100],["prep","Preparation time (minutes)","number",i.prep_minutes]],async b=>{
    await api("/menu",{id:i.id,name:b.name,spice:b.spice,price_paise:Math.round(Number(b.price)*100),prep_minutes:Number(b.prep)},"PATCH");
    d.close();await refresh();
  },"Save dish");
},x);btn(i.available?"Hide":"Show",async()=>{await api("/menu",{id:i.id,available:!i.available},"PATCH");await refresh()},x)}
const add=form(s,[["name","Dish name","text"],["price","Price (₹)","number"]],async b=>{
  const data=pick.files[0]?await compressPhoto(pick.files[0],"dish"):null;
  const dish=await api("/menu",{name:b.name,price_paise:Math.round(Number(b.price)*100)});
  if(data)try{await api("/photos/"+dish.id,{data})}catch{notice("Dish saved. Retry the photo from its menu row.")}
  await refresh();
},"Add dish");
const lab=el("label","Dish photo (optional)",add),pick=el("input",undefined,lab);
pick.type="file";pick.accept="image/jpeg,image/png,image/webp";add.insertBefore(lab,add.querySelector("button"));
return}
if(tab==="Inventory"){const s=section(body,"Stock, price and preparation");const inventory=await api("/inventory");await supplies(s,inventory);for(const i of inventory){const x=section(s,i.name);form(x,[["stock","Stock (blank = untracked)","number",i.stock??"",[],true],["price","Price (₹)","number",i.price_paise/100],["prep","Prep minutes","number",i.prep_minutes]],async b=>{await api("/inventory",{id:i.id,stock:b.stock===""?null:Number(b.stock),price_paise:Math.round(Number(b.price)*100),prep_minutes:Number(b.prep)},"PATCH");notice("Saved")},"Save")}return}
if(tab==="Tables"||tab==="POS"){const s=section(body,tab==="POS"?"POS & Billing":"Tables & QR");el("p","The first cart item reserves a table for 10 minutes. Once ordered, the table stays locked until payment or cancellation.",s);const tables=await api("/tables");
if(tab==="POS"){btn("Bill history",()=>billHistory(s),s);if(isAdmin())btn("Daily report",()=>{tab="Reports";return refresh()},s)}
const room=el("div",undefined,s);room.className="directory";
if(!tables.length)el("p","No tables yet.",room);
for(const t of tables){
 if(!t.enabled&&tab!=="Tables")continue;
 const x=section(room,t.label);el("small",t.branch+" · "+t.seats+" seats",x);
 const status=el("span",undefined,x);status.className="pill "+(t.session_id||t.cart_held?"preparing":"ready");
 icon(t.session_id||t.cart_held?"LockKeyhole":"Table2",status,14);status.append(!t.enabled?"Disabled":t.session_id?"Locked":t.cart_held?"Cart active":"Available");if(tab==="Tables"&&isAdmin()){tableTools(x,t);if(!t.enabled)continue;const url=new URL("/r/"+current.slug,location.origin);url.searchParams.set("table",t.qr_token);const a=el("a","Open table website",x);a.href=url.href;a.target="_blank";a.rel="noopener noreferrer";btn("Print QR",()=>printQR(t.label,url.href),x)}if(t.session_id){extrasUI(x,t);line(x,"Dining subtotal",money(t.subtotal));if(isPos())btn(t.invoice_id?"View bill / collect":"Generate bill",()=>billDialog(t),x);if(isWait()&&!t.invoice_id)btn("Add sub-order",()=>suborder(t),x);
 if(isPos()){
  const release=btn("Release table",()=>releaseTable(t),x);
  release.className="quiet";release.disabled=tab!=="POS"&&!t.invoice_id;
 }}}if(tab==="Tables"&&isAdmin()){
 const add=btn("Add table",()=>{
   const d=dialog("Add table");
   form(d,[["label","Table label","text"]],async b=>{await api("/tables",b);d.close();await refresh()},"Create table");
 },s);
 s.insertBefore(add,room);
}return}
if(tab==="Kitchen"||tab==="Orders"){const s=section(body,tab==="Kitchen"?"Kitchen queue":"Orders");if(tab==="Orders"&&orderStatus!=="Live")return orderHistory(s);if(tab==="Orders")btn("Order history",()=>{orderStatus="All";return refresh()},s);const [orders,online]=await Promise.all([api("/orders"),portal==="kitchen"?api("/online-orders"):[]]);
for(const o of online.filter(o=>["RECEIVED","PREPARING","READY"].includes(o.status)))orders.push({...o,label:o.fulfillment+" · Online",source:"ONLINE"});
orders.sort((a,b)=>Date.parse(a.created_at)-Date.parse(b.created_at));
if(portal==="kitchen")trackAlerts(orders.filter(o=>o.status==="RECEIVED").map(o=>[o.id,o.label+" · New order"]));if(portal==="waiter")trackAlerts(orders.filter(o=>o.status==="READY").map(o=>[o.id,o.label+" · Ready to serve"]));const lanes=el("div",undefined,s);lanes.className="lanes";for(const state of ["RECEIVED","PREPARING","READY",...(tab==="Orders"?["SERVED","CANCELLED"]:[])]){const lane=section(lanes,(state==="RECEIVED"?"Upcoming":titleCase(state.toLowerCase()))+" · "+orders.filter(o=>o.status===state).length);lane.className="lane";lane.dataset.state=state;if(!orders.some(o=>o.status===state))el("p","No orders",lane);for(const o of orders.filter(o=>o.status===state)){const x=section(lane,o.label);x.className="ticket";if(state==="RECEIVED"&&o===orders.find(row=>row.status===state))x.classList.add("next-up");renderTicket(x,o,["OWNER","ADMIN","KITCHEN"].includes(current.role))}}return}
if(tab==="Service"){const s=section(body,"Waiter and bill requests");const calls=await api("/calls");if(portal==="waiter")trackAlerts(calls.map(c=>[c.id,c.label+" · "+c.kind+" requested"]));if(!calls.length){const empty=el("div",undefined,s);empty.className="empty";icon("ConciergeBell",empty,40);el("h3","All caught up",empty);el("p","New table requests will appear here.",empty)}for(const c of calls){const x=line(s,c.label,c.kind);btn("Resolve",async()=>{await api("/calls",{id:c.id},"PATCH");await refresh()},x)}return}
if(tab==="Offers"){const s=section(body,"Discounts & vouchers");const edit=offerForm;for(const o of await api("/offers"))edit(section(s,o.name),o);edit(section(s,"New offer"));return}
if(tab==="Website")return editSite(body);
if(tab==="Settings"){const s=section(body,"Billing settings"),v=await api("/settings");form(s,[["tax","Configured GST %","number",v.tax_bps/100],["gstin","GSTIN","text",v.gstin,[],true],["upi","UPI ID","text",v.upi_id,[],true]],async b=>{await api("/settings",{tax_bps:Math.round(Number(b.tax)*100),gstin:b.gstin,upi_id:b.upi},"PATCH");notice("Settings saved")},"Save");return}
if(tab==="Staff"){const s=section(body,"Staff accounts");for(const a of await api("/staff")){const x=line(s,a.email,a.role+" · "+(a.active?"Active":"Disabled"));if(a.role!=="OWNER"&&a.active){staffLink(x,a);btn(a.enrolled?"Replace authenticator":"Set up authenticator",()=>recover(a.id,a.email,a.enrolled),x)}if(a.role!=="OWNER")btn(a.active?"Disable":"Enable",async()=>{await api("/staff",{id:a.id,active:!a.active},"PATCH");await refresh()},x)}form(s,[["email","Staff email","email"],["role","Role","select","KITCHEN",["ADMIN","KITCHEN","WAITER"]]],async b=>{const d=dialog("Set up staff");try{await enroll(b,d)}catch(e){d.close();throw e}},"Set up staff authenticator");return}
if(tab==="Reports")return salesReport(section(body,"Daily sales report"))}
const indiaDay=()=>new Intl.DateTimeFormat("en-CA",{timeZone:"Asia/Kolkata",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date());
const indiaTime=value=>new Date(value).toLocaleTimeString("en-IN",{timeZone:"Asia/Kolkata",hour:"2-digit",minute:"2-digit"});
const rupees=value=>Math.round(Number(value)*100);
function releaseTable(t){
 const d=dialog("Release · "+t.label);
 el("p","This frees the table. Any unpaid balance remains in bill history.",d);
 const fields=tab==="POS"&&isAdmin()?[["mode","Release mode","select","Served only",["Served only","Override and move to pickup"]],["reason","Reason required for override","text","",[],true]]:[];
 form(d,fields,async b=>{
  const override=b.mode==="Override and move to pickup";
  if(override&&!b.reason.trim())throw Error("Enter the reason for override.");
  if(!confirm(override?"Invoice confirmed food, cancel unpriced extras and move active tickets to pickup?":"Release this dining session?"))return;
  await api("/release",{table_id:t.id,session_id:t.session_id,override,reason:b.reason,confirmed:true});
  d.close();await refresh();
 },"Confirm release");
}
function tableTools(x,t){
 const busy=t.session_id||t.cart_held;
 async function change(action,data={}){
  await api("/tables",{id:t.id,action,...data},action==="archive"?"DELETE":"PATCH");
  await refresh();
 }
 const menu=el("details",undefined,x);menu.className="manage-table";
 el("summary","Manage table",menu);
 if(busy){el("p","Complete the cart or dining session before editing.",menu);return}
 btn("Edit table",()=>{
  const d=dialog(t.label);
  form(d,[["label","Table name","text",t.label],["branch","Branch / section","text",t.branch],["seats","Seats","number",t.seats]],async b=>{
   await change("edit",{...b,seats:Number(b.seats)});d.close();
  },"Save table");
 },menu);
 btn(t.enabled?"Disable":"Enable",()=>change(t.enabled?"disable":"enable"),menu).className="quiet";
 btn("Replace QR",async()=>{if(confirm("Replace the QR for "+t.label+"? The old QR will stop working."))await change("rotate")},menu).className="quiet";
 btn("Delete table",async()=>{if(confirm("Delete "+t.label+" and retire its QR? Past invoices and orders will be kept."))await change("archive")},menu).className="danger";
}
function extrasUI(x,t){
 for(const item of t.extras){
  const box=section(x,item.qty+" × "+item.name);el("small","Price pending · "+item.note,box);
  const payload={session_id:t.session_id,table_id:t.id,id:item.id};
  btn("Set price",()=>{
   const d=dialog(item.name);
   form(d,[["price","Price each (₹)","number"]],async b=>{
    await api("/extras",{...payload,price:rupees(b.price)});d.close();await refresh();
   },"Send to kitchen");
  },box);
  btn("Cancel extra",async()=>{if(confirm("Remove this pending extra?")){await api("/extras",{...payload,cancel:true});await refresh()}},box).className="quiet";
 }
}
function customDish(d,t){
 const x=section(d,"Off-menu item"),id=crypto.randomUUID();
 form(x,[["name","Dish name","text"],["qty","Quantity","number",1],["price","Price each (₹) · blank for later","number","",[],true],["note","Instructions","text","",[],true]],async b=>{
  await api("/extras",{table_id:t.id,session_id:t.session_id,id,name:b.name,qty:Number(b.qty),price:b.price===""?null:rupees(b.price),note:b.note});
  d.close();await refresh();
 },"Add extra");
}
function renderTicket(x,o,kitchen){
 const state=o.status;
 if(o.detached_at)el("strong","Released table · Pickup",x);
 el("span","Order #"+o.id.slice(0,8),x).className="ticket-order";
 el("span",state,x).className="pill "+state.toLowerCase();
 el("small",(o.parent_id?"Sub-order · ":"")+o.source+" · "+indiaTime(o.created_at),x);
 for(const i of o.items){
  const row=el("div",undefined,x);row.className="kitchen-line";
  el("strong",i.qty+" × "+i.name,row);
  if(i.note)el("p",i.note,row);
  if(i.id&&["RECEIVED","PREPARING"].includes(state)){
   const mins=Math.max(0,Math.floor((Date.now()-Date.parse(i.started_at||o.created_at))/60000));
   el("small",i.stage+" · "+mins+" min"+(i.prep_minutes?" / "+i.prep_minutes+" min":""),row).className=mins>i.prep_minutes&&i.stage!=="READY"?"error":"";
   if(kitchen&&i.stage!=="READY")btn(i.stage==="RECEIVED"?"Start dish":"Dish ready",async()=>{
    await api("/items",{id:i.id,order:o.id,next:i.stage==="RECEIVED"?"PREPARING":"READY"},"PATCH");await refresh();
   },row).className="quiet";
  }
 }
 if(o.cancelled_at)el("small","Cancelled by "+o.cancelled_by+" · "+indiaTime(o.cancelled_at)+" "+(o.cancel_reason||""),x);
 const next={RECEIVED:"PREPARING",PREPARING:"READY",READY:"SERVED"}[state];
 if(next&&((next==="SERVED"&&isWait())||(next!=="SERVED"&&kitchen)))btn(next==="PREPARING"?"Start preparation":next==="READY"?"Mark ready":"Mark served",async()=>{
  await api(o.source==="ONLINE"?"/online-orders":"/orders",{id:o.id,expected:state,next},"PATCH");await refresh();
 },x);
 if(!o.detached_at&&state==="RECEIVED"&&kitchen&&o.source!=="ONLINE")btn("Cancel order",async()=>{
  const reason=prompt("Cancel order? Enter a reason (optional).");
  if(reason!==null){await api("/orders",{id:o.id,expected:state,next:"CANCELLED",reason},"PATCH");await refresh()}
 },x).className="danger";
}
let orderDay="",orderStatus="All";
const openGroups=new Set();
async function orderHistory(s){
 const day=orderDay||indiaDay();
 const [orders,ledger]=await Promise.all([api("/orders?date="+day),api("/ledger?date="+day)]);
 const bar=el("div",undefined,s);bar.className="order-filter";
 const shift=n=>{const v=new Date(day+"T12:00:00Z");v.setUTCDate(v.getUTCDate()+n);orderDay=v.toISOString().slice(0,10);return refresh()};
 btn("←",()=>shift(-1),bar).setAttribute("aria-label","Previous day");
 const input=el("input",undefined,bar);input.type="date";input.value=day;input.onchange=()=>{if(input.value){orderDay=input.value;refresh()}};
 btn("→",()=>shift(1),bar).setAttribute("aria-label","Next day");
 const filter=el("select",undefined,bar);
 for(const stage of ["All","RECEIVED","PREPARING","READY","SERVED","CANCELLED"]){
  const count=orders.filter(o=>stage==="All"||o.status===stage).length;
  el("option",stage+" ("+count+")",filter).value=stage;
 }
 filter.value=orderStatus;filter.onchange=()=>{orderStatus=filter.value;refresh()};
 btn("Today",()=>{orderDay="";orderStatus="All";return refresh()},bar);
 btn("Live orders",()=>{orderStatus="Live";return refresh()},bar).className="quiet";
 line(s,"Payments received · IST",money(ledger.payments.reduce((n,i)=>n+Number(i.amount),0)));
 const groups=new Map();
 for(const o of orders){const key=o.parent_id||o.id;if(!groups.has(key))groups.set(key,[]);groups.get(key).push(o)}
 let visible=0;
 for(const [key,group] of [...groups].reverse()){
  if(orderStatus!=="All"&&!group.some(o=>o.status===orderStatus))continue;
  visible++;
  const root=group.find(o=>!o.parent_id)||group[0],items=group.filter(o=>o.status!=="CANCELLED");
  const detail=el("details",undefined,s);detail.className="order-group";detail.dataset.group=key;
  detail.open=openGroups.has(key);detail.ontoggle=()=>{if(detail.isConnected){if(detail.open)openGroups.add(key);else openGroups.delete(key)}};
  const title=el("summary",undefined,detail);
  el("strong",root.label+" · #"+key.slice(0,8)+" · "+indiaTime(root.created_at),title);
  el("span","Sub-orders "+(group.length-1||"NA")+" · "+items.flatMap(o=>o.items).reduce((n,i)=>n+i.qty,0)+" items · "+money(items.reduce((n,o)=>n+Number(o.total_paise),0)),title);
  el("small",[...new Set(group.map(o=>o.status))].join(" · "),title);
  for(const o of group)renderTicket(section(detail,o.parent_id?"Sub-order":"Main order"),o,true);
 }
 if(!visible)el("p","No matching orders.",s);
}
function reportTable(parent,title,headers,rows){
 if(!rows.length)return;
 el("h3",title,parent);
 const wrap=el("div",undefined,parent);wrap.className="report-wrap";
 const table=el("table",undefined,wrap),head=el("tr",undefined,el("thead",undefined,table)),body=el("tbody",undefined,table);
 for(const h of headers)el("th",h,head);
 for(const row of rows){const tr=el("tr",undefined,body);for(const v of row)el("td",v,tr)}
}
async function billHistory(s){
 const d=dialog("Bill history");
 const out=el("div",undefined,d);
 async function show(date){
  const data=await api("/ledger?date="+date);
  out.replaceChildren();
  if(!data.bills.length)el("p","No invoices or outstanding bills.",out);
  for(const b of data.bills){
   const x=line(out,b.label+" · "+b.id.slice(0,8),money(b.total));
   btn(Number(b.paid)<Number(b.total)?"View balance":"Receipt",()=>billDialog(b),x);
  }
 }
 form(d,[["day","Date (IST)","date",indiaDay()]],b=>show(b.day),"View bills");await show(indiaDay());
}
async function salesReport(s){
 const out=el("div",undefined,s);out.className="daily-report";
 async function show(day){
  const [r,l,orders]=await Promise.all(["/report","/ledger","/orders"].map(path=>api(path+"?date="+day)));
  out.replaceChildren();el("h2",current.name+" · "+day+" IST",out);
  line(out,"Order value",money(Number(r.order_value)+Number(r.online_value)));
  line(out,"Actual collected",money(Number(r.collected)+Number(r.online_collected)));
  line(out,"Online collections",money(r.online_collected));
  for(const p of r.payments)line(out,p.method,money(p.amount));
  reportTable(out,"Table orders",["Time","Table","Order / parent","Items","Status","Value"],orders.map(o=>[indiaTime(o.created_at),o.label,o.id.slice(0,8)+(o.parent_id?" / "+o.parent_id.slice(0,8):""),o.items.map(i=>i.qty+" × "+i.name).join(", "),o.status+(o.cancelled_by?" · "+o.cancelled_by+" "+(o.cancel_reason||""):""),money(o.total_paise)]));
  reportTable(out,"Online",["Time","Mode","Order","Status","Value"],r.orders.filter(o=>["DELIVERY","PICKUP"].includes(o.label)).map(o=>[indiaTime(o.created_at),o.label,o.id.slice(0,8),o.status,money(o.total_paise)]));
  reportTable(out,"Invoices and outstanding balances",["Table","Invoice","Discount","Tax","Total","Due"],l.bills.map(b=>[b.label,b.id.slice(0,8),money(b.discount),money(b.tax),money(b.total),money(b.total-b.paid)]));
  reportTable(out,"Payments",["Time","Invoice","Method","Reference","Paid"],l.payments.map(p=>[indiaTime(p.created_at),p.invoice_id.slice(0,8),p.method,p.reference,money(p.amount)]));
  btn("Print / Save as PDF",()=>printSection(out),out);
 }
 form(s,[["day","Report date (IST)","date",indiaDay()]],b=>show(b.day),"View report");await show(indiaDay());
}
async function supplies(s,menu){
 const data=await api("/supplies"),x=section(s,"Ingredients & recipes");
 const update=async b=>{await api("/supplies",b);await refresh()};
 for(const i of data.ingredients){
  const row=line(x,i.name,i.stock+" "+i.unit);
  if(Number(i.stock)<=Number(i.minimum))el("span","Low stock",row).className="pill";
 }
 const add=el("details",undefined,x);el("summary","New ingredient",add);
 form(add,[["name","Name","text"],["unit","Unit (g, ml, pcs)","text"],["stock","Opening stock","number",0],["minimum","Low stock alert","number",0]],b=>update({...b,action:"add",stock:+b.stock,minimum:+b.minimum}),"Save ingredient");
 if(data.ingredients.length){
  const list=data.ingredients.map(i=>({value:i.id,label:i.name+" · "+i.unit}));
  const ingredient=["ingredient","Ingredient","select",list[0].value,list];
  const buy=el("details",undefined,x);el("summary","Supplier purchases",buy);
  const id=crypto.randomUUID();
  form(buy,[ingredient,["supplier","Supplier","text"],["qty","Quantity","number"],["cost","Total cost (₹)","number"]],b=>update({...b,id,action:"purchase",qty:+b.qty,cost:rupees(b.cost)}),"Receive stock");
  reportTable(buy,"Recent purchases",["Supplier","Ingredient","Qty","Cost"],data.purchases.map(p=>[p.supplier,list.find(i=>i.value===p.ingredient_id)?.label,p.quantity,money(p.cost)]));
  if(menu.length){
   const rec=el("details",undefined,x);el("summary","Recipes",rec);
   el("p","Enter the quantity used for one serving. Enter 0 to remove a recipe line.",rec);
   form(rec,[["menu","Dish","select",menu[0].id,menu.map(i=>({value:i.id,label:i.name}))],ingredient,["qty","Quantity per serving","number"]],b=>update({...b,action:"recipe",qty:+b.qty}),"Save recipe");
   for(const r of data.recipes)line(rec,menu.find(i=>i.id===r.menu_id)?.name,list.find(i=>i.value===r.ingredient_id)?.label+" × "+r.quantity);
  }
 }
 x.querySelectorAll("input[type=number]").forEach(i=>i.step="0.001");
 const demand=el("details",undefined,x);el("summary","Seven-day dine-in demand",demand);
 for(const i of menu)line(demand,i.name,(Number(data.demand.find(r=>r.id===i.id)?.sold||0)/7).toFixed(1)+" per day");
}
function offerForm(parent,o={}){
 return form(parent,[["name","Offer name","text",o.name||""],["code","Voucher code (blank = public)","text",o.code||"",[],true],["type","Discount type","select",o.fixed_paise?"Fixed ₹":"Percent",["Percent","Fixed ₹"]],["amount","Discount","number",o.fixed_paise?o.fixed_paise/100:o.bps?o.bps/100:""],["cap","Maximum savings (₹, optional)","number",o.cap_paise?o.cap_paise/100:"",[],true],["min","Minimum subtotal (₹)","number",(o.min_paise||0)/100],["active","Status","select",o.active===false?"Disabled":"Active",["Active","Disabled"]]],async b=>{
  const fixed=b.type==="Fixed ₹";
  await api("/offers",{id:o.id,name:b.name,code:b.code,bps:fixed?10000:rupees(b.amount),fixed:fixed?rupees(b.amount):null,cap:b.cap?rupees(b.cap):null,min_paise:rupees(b.min),active:b.active==="Active"},o.id?"PATCH":"POST");await refresh();
 },"Save offer");
}
function loyaltyUI(s){
 const box=el("details",undefined,s);el("summary","Claim loyalty points",box);
 form(box,[["code","Existing loyalty code (blank for new)","text","",[],true]],async b=>{
  const result=await api(gp("/loyalty"),b);
  box.replaceChildren();el("summary","Points earned · "+result.earned,box);line(box,"Total points",result.points);
  el("p","Save this private code for your next visit.",box);el("code",result.code,box);
 },"Claim points");
}
function portalLinks(r){const d=dialog(r.name+" · Website and portals");for(const [label,suffix] of [["Restaurant website",""],["Online ordering","/order"],["Team access","/team"],["Admin","/admin"],["Kitchen","/kitchen"],["Waiter","/waiter"]]){const url=location.origin+"/r/"+r.slug+suffix,x=section(d,label),link=el("a",url,x);link.href=url;link.target="_blank";link.rel="noopener noreferrer";btn("Copy link",async()=>{await navigator.clipboard.writeText(url);notice("Link copied")},x)}}
function onboard(){const d=dialog("Register restaurant"),f=form(d,[["name","Restaurant name","text"],["slug","Website address (auto generated)","text"],["email","Owner email","email"],["plan","Subscription plan","select","STARTER",["STARTER","PRO","BUSINESS"]]],async b=>{await enroll(b,d)},"Set up owner authenticator");let edited=false;f.elements.slug.oninput=()=>edited=true;f.elements.name.oninput=()=>{if(!edited)f.elements.slug.value=f.elements.name.value.normalize("NFKD").replace(/[\u0300-\u036f]/g,"").toLowerCase().replace(/[^a-z0-9]+/g,"-").replace(/^-+|-+$/g,"").slice(0,40).replace(/-+$/g,"")};}
function dialog(title){document.querySelector("dialog")?.remove();const d=el("dialog",undefined,document.body);el("h2",title,d);btn("Close",()=>d.close(),d);d.addEventListener("close",()=>d.remove());d.showModal();return d}
async function printQR(label,url){
  const {default:QRCode}=await import("/qr.js");
  const d=dialog(current.name);d.classList.add("table-qr");
  el("h3",label,d);
  const canvas=el("canvas",undefined,d);
  await QRCode.toCanvas(canvas,url,{width:520,margin:4});
  el("p","Scan to view the menu and order at your table.",d);
  btn("Print QR",()=>printSection(d),d);
}
function printSection(s){document.querySelectorAll(".print-target").forEach(x=>x.classList.remove("print-target"));s.classList.add("print-target");document.body.classList.add("printing");try{window.print()}finally{document.body.classList.remove("printing");s.classList.remove("print-target")}}
async function suborder(t){const d=dialog("Sub-order · "+t.label),menu=(await api("/menu")).filter(i=>i.available&&i.stock!==0),rid=crypto.randomUUID();if(!menu.length){customDish(d,t);return}form(d,[["id","Dish","select",menu[0].id,menu.map(i=>({value:i.id,label:i.name+" · "+money(i.price_paise)}))],["qty","Quantity","number",1],["note","Instructions","text","",[],true]],async b=>{await api("/suborders",{table_id:t.id,session_id:t.session_id,request_id:rid,items:[{id:b.id,qty:Number(b.qty),note:b.note}]});d.close();await refresh()},"Send to kitchen");customDish(d,t)}
function receipt(parent,b){el("h2",b.seller_name||"Invoice",parent);el("p","Invoice "+b.id+(b.gstin?" · GSTIN "+b.gstin:""),parent);for(const i of b.items||[])line(parent,i.qty+" × "+i.name,money(i.qty*i.price_paise));line(parent,"Subtotal",money(b.subtotal));line(parent,(b.offer_name||"Offer discount")+(b.voucher_code?" · "+b.voucher_code:""),"−"+money(b.offer_discount));line(parent,"Additional discount","−"+money(b.extra_discount));line(parent,"Tax ("+b.tax_bps/100+"%)",money(b.tax));line(parent,"Final payable",money(b.total));for(const p of b.payments||[])line(parent,p.method+(p.reference?" · "+p.reference:""),money(p.amount));line(parent,"Paid",money(b.paid));line(parent,"Balance",money(Number(b.total)-Number(b.paid)))}
function quote(sub,offer,tax,extra=0){const discount=offer&&sub>=Number(offer.min_paise||0)?Math.min(sub,Number(offer.cap_paise??sub),Number(offer.fixed_paise??Math.round(sub*Number(offer.bps||0)/10000))):0;const x=Math.round((sub-discount)*extra/10000),net=sub-discount-x,gst=Math.round(net*Number(tax||0)/10000);return {discount,extra:x,net,gst,total:net+gst}}
function breakup(parent,sub,offer,tax,extra=0){const q=quote(sub,offer,tax,extra);parent.replaceChildren();line(parent,"Subtotal",money(sub));line(parent,(offer?.name||offer?.offer_name||"Offer discount"),"−"+money(q.discount));if(extra)line(parent,"Additional discount","−"+money(q.extra));line(parent,"After discounts",money(q.net));line(parent,"Estimated GST ("+Number(tax||0)/100+"%)",money(q.gst));line(parent,"Estimated payable",money(q.total));return q}
async function billDialog(t){const b=await api("/bill?session="+t.session_id),d=dialog("Billing · "+t.label);if(b.preview){
if(isAdmin()){
 const choices=(await api("/offers")).filter(o=>o.active&&!o.code);
 form(d,[["offer","Table discount","select","",[{value:"",label:"Remove current offer"},...choices.map(o=>({value:o.id,label:o.name}))]]],async v=>{
  await api("/table-offer",{session:t.session_id,offer:v.offer});d.close();await billDialog(t);
 },"Update offer");
}
const out=el("div",undefined,d),f=form(d,[["extra","Additional discount % (optional)","number",0]],async v=>{await api("/bill",{table_id:t.id,session_id:t.session_id,expected_subtotal:Number(b.subtotal),extra_bps:Math.round(Number(v.extra)*100)});d.close();await billDialog(t);await refresh()},"Generate bill");const render=()=>breakup(out,Number(b.subtotal),b,b.tax_bps,Math.min(9999,Math.max(0,Math.round(Number(f.elements.extra.value)*100)||0)));f.elements.extra.min=0;f.elements.extra.max=99.99;f.elements.extra.oninput=render;render();return}const block=el("div",undefined,d);receipt(block,b);btn("Print / Save PDF",()=>printSection(block),d);const due=Number(b.total)-Number(b.paid);if(due>0){let request=crypto.randomUUID();form(d,[["amount","Received amount (₹)","number",due/100],["method","Method","select","CASH",["CASH","UPI","CARD"]],["reference","UPI/card reference","text","",[],true]],async v=>{if(!confirm("Confirm funds were actually received?"))return;const result=await api("/payments",{invoice_id:b.id,request_id:request,amount:Math.round(Number(v.amount)*100),method:v.method,reference:v.reference,confirmed:true});notice(result.settled?"Paid · table released":"Partial payment recorded");d.close();await billDialog(t);await refresh()},"Record received payment")}}
const gp=(suffix="")=>"/guest/"+qr+suffix+(slug?"?slug="+encodeURIComponent(slug):"");
async function guest(){clearTimer();const gen=++generation;try{guestData=await api(gp());renderGuest();if(guestData.status==="OPEN"||guestData.status==="NEW"){const tick=async()=>{if(gen!==generation)return;try{if(!document.hidden&&!cartBusy&&!app.contains(document.activeElement)&&!document.querySelector("dialog[open]")){const data=await api(gp());if(gen===generation&&!cartBusy&&!document.querySelector("dialog[open]")){guestData=data;renderGuest()}}}catch(e){if(e.status===423){locked();return}}if(gen===generation)timer=setTimeout(tick,15000)};timer=setTimeout(tick,15000)}}catch(e){if(e.status===423)return locked();app.replaceChildren();el("h2",e.message);btn("Refresh",guest)}}
function renderGuest(){const d=guestData;tabIcon("guest",d.restaurant_id,d.logo_id);document.title=d.table+" · "+d.restaurant;
  const query=app.querySelector("#table-menu .search")?.value||"";
  const content=publicSite({name:d.restaurant,id:d.restaurant_id,website:d.website,logo_id:d.logo_id,cover_id:d.cover_id},d);
  if(d.bill){const s=section(content,d.status==="CLOSED"&&Number(d.bill.paid)>=Number(d.bill.total)?"Thank you!":"Your final bill");s.id="table-bill";receipt(s,d.bill);if(d.status==="CLOSED"&&Number(d.bill.paid)>=Number(d.bill.total)&&!d.bill.rewarded)loyaltyUI(s);btn("Print / Save PDF",()=>printSection(s),s)}
  if(d.status==="CLOSED"||d.status==="CANCELLED"){if(d.bill&&Number(d.bill.paid)<Number(d.bill.total)){el("p","Balance pending. Pay at the counter and refresh your receipt.",content);btn("Refresh receipt",guest,content)}cart.clear();orderRequest=null;btn("Start new dining session",async()=>{await api(gp("/reset"),{});await guest()},content);return}
  if(d.orders.length){const s=section(content,"My orders");s.id="table-orders";for(const extra of d.extras||[])line(s,extra.qty+" × "+extra.name,"Price pending");for(const o of d.orders){const x=section(s,"#"+o.id.slice(0,8)+" · "+o.status);for(const i of o.items)line(x,i.qty+" × "+i.name+(o.status==="PREPARING"?" · "+i.stage:""),money(i.qty*i.price_paise));if(o.status==="RECEIVED"&&!d.bill)btn("Cancel order",async()=>{if(confirm("Cancel order?")){await api(gp("/cancel"),{id:o.id});await guest()}},x)}btn("Call waiter",async()=>{await api(gp("/call"),{kind:"WAITER"});notice("Waiter requested")},s);btn("Request bill",async()=>{await api(gp("/call"),{kind:"BILL"});notice("Bill requested")},s)}
  if(d.bill)return;
  const s=section(content,"Explore the menu");s.id="table-menu";
  if(!d.menu.length){el("p","No dishes are available right now. Please ask your waiter.",s);if(!d.orders.length)return}
  const search=el("input",undefined,s);search.hidden=!d.menu.length;search.placeholder="Search dishes, drinks...";search.className="search";const grid=el("div",undefined,s);grid.className="menu-grid";search.oninput=()=>{for(const c of grid.children)c.hidden=!c.dataset.name.includes(search.value.toLowerCase())};for(const i of d.menu){const x=section(grid,undefined);x.className="card food";x.dataset.name=i.name.toLowerCase();const art=el("div",undefined,x);art.className="foodart";if(i.photo_id)imageAt(art,d.restaurant_id,i.photo_id,"dish-photo");else icon("CookingPot",art,24);const bdy=el("div",undefined,x);bdy.className="foodbody";el("h3",i.name,bdy);if(i.spice)el("small",i.spice,bdy);el("p",money(i.price_paise),bdy).className="price";stepper(bdy,i.name,cart.get(i.id)?.qty||0,Math.min(50,i.stock??50),qty=>changeDish(i,qty))}
  if(query){search.value=query;search.oninput()}
  const out=el("div",undefined,content);out.id="checkout";renderCheckout()}
let cartBusy=false;
async function changeDish(item,qty){
  if(cartBusy)return;
  cartBusy=true;
  const first=!cart.size,empty=!qty&&cart.size===1;
  try{
    if(guestData.status==="NEW"){
      await api(gp("/cart"),empty?{release:true}:{id:qty?item.id:[...cart.keys()].find(id=>id!==item.id)});
    }
    if(qty)cart.set(item.id,{qty,note:cart.get(item.id)?.note||""});
    else cart.delete(item.id);
    orderRequest=null;
    renderGuest();
    if(first&&qty)cartDialog(item);
  }finally{cartBusy=false}
}
function cartTotals(){
  let subtotal=0,count=0;
  for(const [id,x] of cart){
    const dish=guestData.menu.find(i=>i.id===id);
    if(!dish){cart.delete(id);orderRequest=null;continue}
    subtotal+=dish.price_paise*x.qty;count+=x.qty;
  }
  return {subtotal,count};
}
function renderCheckout(){
  const d=guestData,out=document.querySelector("#checkout");
  const {subtotal,count}=cartTotals();
  if(count){
    const dock=el("div",undefined,out);dock.className="dine-dock";
    btn(count+(count===1?" item":" items")+" · "+money(subtotal)+"   |   Review order →",()=>cartDialog(),dock);
  }
  if(d.orders.length){
    const s=section(out,"Dining total · "+d.table);
    diningBreakup(s,d,0);
    if(d.status==="OPEN"){for(const o of d.offers)btn("Apply "+o.name,async()=>{await api(gp("/offer"),{id:o.id});await guest()},s);form(s,[["code","Voucher code","text"]],async b=>{await api(gp("/offer"),{code:b.code});await guest()},"Apply voucher");if(d.offer)btn("Remove offer",async()=>{await api(gp("/offer"),{});await guest()},s)}else el("p","You can apply dining offers after your first order.",s);
  }
}
function diningBreakup(s,d,subtotal){
  const existing=d.orders.filter(o=>o.status!=="CANCELLED").reduce((sum,o)=>sum+Number(o.total_paise),0);
  if(existing&&subtotal){
    line(s,"Previously ordered",money(existing));
    line(s,"Current cart",money(subtotal));
  }
  breakup(el("div",undefined,s),existing+subtotal,d.offer,d.tax_bps);
  el("small","Estimate for the entire table. Final discounts and tax may change.",s);
}
function cartDialog(added){
  if(cartBusy&&!added)return;
  const d=guestData,{subtotal,count}=cartTotals();
  if(!count)return;
  const box=el("dialog",undefined,document.querySelector(".dine-site"));
  box.className="dine-dialog";
  box.setAttribute("aria-labelledby","cart-title");
  box.addEventListener("close",()=>box.remove(),{once:true});
  box.oncancel=e=>{if(box.hasAttribute("aria-busy"))e.preventDefault()};
  function heading(title){
    box.replaceChildren();
    el("small",d.restaurant+" · "+d.table,box);
    el("h2",title,box).id="cart-title";
  }
  function back(){
    btn("Add more dishes",()=>box.close(),box).className="quiet";
  }
  function review(){
    heading("Review your order");
    for(const [id,x] of cart){
      const i=d.menu.find(item=>item.id===id);
      line(box,x.qty+" × "+i.name,money(i.price_paise*x.qty));
      const note=el("input",undefined,box);
      note.placeholder="Special instructions (optional)";note.maxLength=300;note.value=x.note;
      note.setAttribute("aria-label","Instructions for "+i.name);
      note.oninput=()=>{x.note=note.value;orderRequest=null};
    }
    diningBreakup(box,d,subtotal);
    const error=el("p","",box);error.setAttribute("role","alert");
    const place=btn("Place order",async()=>{
      box.setAttribute("aria-busy","true");
      box.querySelectorAll("button,input").forEach(x=>x.disabled=true);
      try{
        orderRequest||=crypto.randomUUID();
        await api(gp("/order"),{request_id:orderRequest,items:Array.from(cart,([id,x])=>({id,...x}))});
        cart.clear();orderRequest=null;box.close();
        notice("Order sent to kitchen");await guest();
        document.getElementById("table-orders")?.scrollIntoView({behavior:"smooth"});
      }catch(e){
        error.textContent=e.message;
        box.removeAttribute("aria-busy");
        box.querySelectorAll("button,input").forEach(x=>x.disabled=false);
      }
    },box);
    place.className="dine-action";back();box.scrollTop=0;
    if(box.open){box.tabIndex=-1;box.focus({preventScroll:true})}
  }
  if(added){
    heading("Added to cart");
    line(box,added.name,money(subtotal));
    if(d.status==="NEW")el("p","Table reserved for your device for 10 minutes after each cart change.",box);
    btn("Review order →",review,box).className="dine-action";back();
  }else review();
  box.showModal();
}
function photoUrl(rid,id){return "/api/photos/"+rid+"/"+id}
function imageAt(parent,rid,id,cls){
  const image=el("img",undefined,parent);
  image.className=cls;image.alt="";image.loading="lazy";image.decoding="async";
  image.src=photoUrl(rid,id);image.onerror=()=>image.remove();return image;
}
async function compressPhoto(file,slot){
  if(!file||!["image/jpeg","image/webp","image/png"].includes(file.type)||file.size>12*1024*1024)
    throw Error("Select a JPG, PNG or WebP up to 12 MB");
  const image=await createImageBitmap(file);
  try{
    const max=slot==="cover"?1500:slot==="logo"?360:720;
    const scale=Math.min(1,max/Math.max(image.width,image.height));
    const canvas=document.createElement("canvas");
    canvas.width=Math.max(1,Math.round(image.width*scale));canvas.height=Math.max(1,Math.round(image.height*scale));
    const ctx=canvas.getContext("2d",{alpha:false});ctx.fillStyle="#fff";ctx.fillRect(0,0,canvas.width,canvas.height);
    ctx.drawImage(image,0,0,canvas.width,canvas.height);
    for(const q of [.83,.69,.52,.35]){
      let url=canvas.toDataURL("image/webp",q);
      if(!url.startsWith("data:image/webp;"))url=canvas.toDataURL("image/jpeg",q);
      if(url.length<400000)return url.split(",")[1];
    }
    throw Error("Try a smaller image");
  }finally{image.close()}
}
function uploadControl(parent,slot,id,label){
  const box=el("div",undefined,parent);box.className="upload";
  const pick=el("input",undefined,box);pick.type="file";pick.hidden=true;pick.accept="image/jpeg,image/png,image/webp";
  const button=btn((id?"Change ":"Upload ")+label,()=>pick.click(),box);
  const remove=btn("Remove",async()=>{
    if(!confirm("Remove "+label+"?"))return;
    await api("/photos/"+slot,{},"DELETE");show(null);
  },box);remove.className="quiet";
  function show(next){
    box.querySelector("img")?.remove();
    if(next)box.prepend(imageAt(box,current.restaurant_id,next,slot==="cover"?"cover-preview":"thumb"));
    button.textContent=(next?"Change ":"Upload ")+label;remove.hidden=!next;
  }
  show(id);
  pick.onchange=async()=>{
    if(!pick.files.length)return;
    button.disabled=remove.disabled=true;
    const old=button.textContent;button.textContent="Uploading…";
    try{
      const data=await compressPhoto(pick.files[0],slot);
      const result=await api("/photos/"+slot,{data});
      show(result.id);notice("Photo saved");
    }catch(e){button.textContent=old;notice(e.message)}
    finally{button.disabled=remove.disabled=false;pick.value=""}
  };
}
function stepper(parent,name,count,max,change){
  const group=el("div",undefined,parent);group.className="stepper";
  function update(n){
    count=n;group.replaceChildren();group.classList.toggle("filled",n>0);
    if(n){
      const minus=btn("−",()=>change(count-1),group);minus.setAttribute("aria-label","Remove one "+name);
      el("strong",String(n),group);
    }
    const plus=btn(n?"+":"Add",()=>change(count+1),group);
    plus.disabled=n>=max;plus.setAttribute("aria-label","Add "+name);
  }
  update(count);return update;
}
function storePage(shop){
  tabIcon("order",shop.id,shop.logo_id);document.body.dataset.view="store";document.title=shop.name+" | Order online";app.replaceChildren();
  const base="/store/"+slug,key="tf-cart-"+shop.id,trackKey="tf-last-"+shop.id;
  const read=k=>{try{return JSON.parse(localStorage.getItem(k))}catch{return null}};
  const save=(k,v)=>{try{localStorage.setItem(k,JSON.stringify(v))}catch{}};
  const saved=read(key),items=new Map(),controls=new Map();
  let token=saved?.token||null;
  for(const i of shop.menu){
    const qty=saved?.qty?.[i.id];
    if(Number.isInteger(qty)&&qty>0)items.set(i.id,Math.min(qty,i.stock??50,50));
  }
  const list=()=>shop.menu.filter(i=>items.has(i.id));
  const persist=()=>save(key,{token,qty:Object.fromEntries(items)});
  const root=el("div");root.className="store";
  const mast=el("div",undefined,root);mast.className="store-head";
  const back=linkTo(mast,shop.name,"/r/"+slug,"ArrowLeft");
  if(shop.logo_id)back.append(imageAt(back,shop.id,shop.logo_id,"store-logo"));
  const track=btn("Last order",()=>showOrder(read(trackKey)),mast);track.className="quiet";track.hidden=!read(trackKey);
  const banner=el("div",undefined,root);banner.className="shop-banner";
  el("small","ORDER ONLINE",banner);el("h1",shop.name,banner);
  el("p",shop.website.ordering==="Pickup and delivery"?"Pickup or delivery · Pay on receipt":"Pickup at restaurant · Pay on collection",banner);
  if(shop.cover_id)imageAt(banner,shop.id,shop.cover_id,"banner-photo");
  const active=shop.website.ordering!=="Paused";
  const dock=el("div",undefined,root);dock.className="cart-dock";
  const main=el("div",undefined,root);main.className="shop-main";
  const catalog=el("div",undefined,main);
  const side=section(main,"Your cart");side.className="basket";
  const search=el("input",undefined,catalog);search.type="search";search.placeholder="Search dishes";search.setAttribute("aria-label",search.placeholder);
  const grid=el("div",undefined,catalog);grid.className="catalog";
  const empty=el("p","No dishes available right now.",catalog);
  if(!active){main.hidden=true;el("p","Online ordering is paused. Please contact the restaurant.",root);return}
  for(const i of shop.menu){
    const card=el("article",undefined,grid);card.dataset.name=i.name.toLowerCase();
    const art=el("div",undefined,card);art.className="dish-art";
    if(i.photo_id)imageAt(art,shop.id,i.photo_id,"dish-photo");else icon("CookingPot",art,36);
    const info=el("div",undefined,card);el("h3",i.name,info);el("small",i.prep_minutes+" min preparation",info);
    const row=el("div",undefined,info);row.className="row";el("strong",money(i.price_paise),row);
    controls.set(i.id,stepper(row,i.name,items.get(i.id)||0,Math.min(50,i.stock??50),n=>change(i,n)));
  }
  search.oninput=()=>{
    const q=search.value.trim().toLowerCase();let n=0;
    for(const card of grid.children){card.hidden=!card.dataset.name.includes(q);if(!card.hidden)n++}
    empty.hidden=n>0;empty.textContent=q?"No dishes match your search.":"No dishes available right now.";
  };search.oninput();
  function change(i,n){
    if(!items.has(i.id)&&items.size>=30)return notice("Up to 30 different dishes per order");
    if(n)items.set(i.id,n);else items.delete(i.id);
    token=null;persist();controls.get(i.id)(n);draw();
  }
  function totals(){
    const sub=list().reduce((a,i)=>a+i.price_paise*items.get(i.id),0),tax=Math.round(sub*shop.tax_bps/10000);
    return {sub,tax,total:sub+tax};
  }
  function draw(){
    side.replaceChildren();dock.replaceChildren();dock.hidden=!items.size;
    el("h2","Your cart",side);
    if(!items.size){icon("ReceiptText",side,32);el("p","Add a dish to get started.",side);return}
    let count=0;
    for(const i of list()){
      const n=items.get(i.id);count+=n;
      const row=line(side,i.name,money(i.price_paise*n));
      stepper(row,i.name,n,Math.min(50,i.stock??50),value=>change(i,value));
    }
    const {sub,tax,total}=totals();
    line(side,"Subtotal",money(sub));line(side,"GST",money(tax));line(side,"Total",money(total));
    btn("Continue to checkout",checkout,side);
    btn(count+" item"+(count===1?"":"s")+"  ·  "+money(total)+"     View cart →",()=>side.scrollIntoView({behavior:"smooth",block:"start"}),dock);
  }
  draw();
  function checkout(){
    const d=dialog("Checkout");
    const modes=shop.website.ordering==="Pickup and delivery"?["Pickup","Delivery"]:["Pickup"];
    for(const i of list())line(d,items.get(i.id)+" × "+i.name,money(items.get(i.id)*i.price_paise));
    const {tax,total}=totals();
    line(d,"GST",money(tax));line(d,"Amount to pay",money(total));
    const hint=el("p","",d);
    const f=form(d,[["mode","Order type","select","Pickup",modes],["name","Your name","text"],["phone","Phone number","tel"],["address","Delivery address","text","",[],true]],async b=>{
      token||=Array.from(crypto.getRandomValues(new Uint8Array(32)),x=>x.toString(16).padStart(2,"0")).join("");persist();
      const order=await api(base+"/orders",{...b,phone:b.phone.replace(/[\s()-]/g,""),mode:b.mode.toUpperCase(),total,token,items:list().map(i=>({id:i.id,qty:items.get(i.id),price:i.price_paise}))});
      save(trackKey,token);track.hidden=false;
      const placed=token;token=null;items.clear();persist();for(const update of controls.values())update(0);draw();d.close();showOrder(placed,order);
    },"Place order · "+money(total));
    f.elements.mode.onchange=()=>{
      const deliver=f.elements.mode.value==="Delivery";
      f.elements.address.closest("label").hidden=!deliver;f.elements.address.required=deliver;
      hint.textContent=deliver?"Pay on delivery. The restaurant handles delivery directly.":"Pay at pickup. "+(shop.website.address||shop.name);
    };f.elements.mode.onchange();
  }
  async function showOrder(secret,initial){
    const d=dialog("Order status"),body=el("div",undefined,d);
    async function load(order){
      if(!d.open)return;
      try{
        const o=order||await api(base+"/track",{token:secret});
        body.replaceChildren();
        el("h3","#"+o.id.slice(0,8)+" · "+o.fulfillment,body);
        el("p",({RECEIVED:"Order placed",PREPARING:"Preparing your food",READY:o.fulfillment==="PICKUP"?"Ready for pickup":"Packed",DISPATCHED:"Out for delivery",COMPLETED:"Completed · Paid",CANCELLED:"Cancelled"})[o.status],body).className="pill";
        for(const i of o.items)line(body,i.qty+" × "+i.name,money(i.price*i.qty));
        line(body,"Total including GST",money(o.total));
        if(!["CANCELLED","COMPLETED"].includes(o.status))setTimeout(()=>load(),15000);
      }catch(e){body.textContent=e.message;btn("Retry",()=>load(),body)}
    }
    await load(initial);
  }
}
async function webQueue(body){
  const orders=await api("/online-orders");
  const s=section(body,"Online orders");
  const kitchen=current.role==="KITCHEN";
  const list=orders.filter(o=>!kitchen||["RECEIVED","PREPARING","READY"].includes(o.status));
  if(!list.length)el("p","No online orders in this queue.",s);
  const grid=el("div",undefined,s);grid.className="directory";
  for(const o of list){
    const card=section(grid,o.fulfillment+" · #"+o.id.slice(0,8));
    el("span",o.status,card).className="pill";
    el("p",new Date(o.created_at).toLocaleString(),card);
    if(!kitchen){
      el("strong",o.customer,card);linkTo(card,o.phone,"tel:"+o.phone,"Phone");
      if(o.address)el("p",o.address,card);
    }
    for(const i of o.items)line(card,i.qty+" × "+i.name,money(i.qty*i.price));
    line(card,"Total · incl. GST "+money(o.tax),money(o.total));
    const action=next=>async()=>{
      if(next==="COMPLETED"&&!confirm("Confirm you received "+money(o.total)+"?"))return;
      if(next==="CANCELLED"&&!confirm("Cancel this order and restore stock?"))return;
      await api("/online-orders",{id:o.id,next,paid:next==="COMPLETED"},"PATCH");await refresh();
    };
    if(o.status==="RECEIVED"){
      btn("Start preparation",action("PREPARING"),card);
      if(!kitchen)btn("Cancel",action("CANCELLED"),card);
    }
    if(o.status==="PREPARING")btn("Mark ready",action("READY"),card);
    if(!kitchen&&o.status==="READY"&&o.fulfillment==="DELIVERY")btn("Out for delivery",action("DISPATCHED"),card);
    if(!kitchen&&(o.status==="DISPATCHED"||o.status==="READY"&&o.fulfillment==="PICKUP"))btn("Collect payment & complete",action("COMPLETED"),card);
  }
}

tabIcon(platform?"platform":document.body.dataset.workspace);
boot().catch(e=>{app.replaceChildren();el("h2","Unable to load workspace");el("p",e.message);btn("Retry",()=>location.reload())});
