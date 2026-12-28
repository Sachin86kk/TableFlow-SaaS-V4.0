const enc=new TextEncoder();
const hex=b=>Array.from(new Uint8Array(b),x=>x.toString(16).padStart(2,"0")).join("");
const unhex=s=>Uint8Array.from(s.match(/../g)||[],x=>parseInt(x,16));
export const randomToken=()=>hex(crypto.getRandomValues(new Uint8Array(32)));
export async function digest(value){return hex(await crypto.subtle.digest("SHA-256",enc.encode(value)))}
async function derive(password,salt){const key=await crypto.subtle.importKey("raw",enc.encode(password),"PBKDF2",false,["deriveBits"]);return hex(await crypto.subtle.deriveBits({name:"PBKDF2",salt:unhex(salt),iterations:100000,hash:"SHA-256"},key,256))}
export async function hashPassword(password){const salt=hex(crypto.getRandomValues(new Uint8Array(16)));return "pbkdf2-sha256:100000:"+salt+":"+await derive(password,salt)}
export async function verifyPassword(password,stored){const [algo,iterations,salt,hash]=stored.split(":");if(algo!=="pbkdf2-sha256"||iterations!=="100000"||!/^[a-f0-9]{32}$/.test(salt)||!/^[a-f0-9]{64}$/.test(hash))return false;const got=await derive(password,salt);let diff=0;for(let i=0;i<64;i++)diff|=got.charCodeAt(i)^hash.charCodeAt(i);return diff===0}
export function validPassword(s){return typeof s==="string"&&s.length>=12&&s.length<=128}
export function validEmail(s){return typeof s==="string"&&s.length<=254&&/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s)}
export function validSlug(s){return typeof s==="string"&&/^[a-z0-9][a-z0-9-]{2,39}$/.test(s)}
export function can(role,permission){return ({OWNER:["menu:read","menu:write","staff:write"],ADMIN:["menu:read","menu:write"],KITCHEN:["menu:read"],WAITER:["menu:read"],POS:["menu:read"],SUPER_ADMIN:["platform:read","platform:write"]}[role]||[]).includes(permission)}
export function cookieToken(header){const m=(header||"").match(/(?:^|;\s*)__Host-tf_session=([a-f0-9]{64})(?:;|$)/);return m?.[1]||null}
export function sessionCookie(token,maxAge=43200){return "__Host-tf_session="+token+"; Path=/; Secure; HttpOnly; SameSite=Strict; Max-Age="+maxAge}
export function sameOrigin(request){return request.headers.get("Origin")===new URL(request.url).origin}
