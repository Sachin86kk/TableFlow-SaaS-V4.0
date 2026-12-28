import {DurableObject} from "cloudflare:workers";
export class TenantUpdates extends DurableObject {
 async fetch(r){const p=new URL(r.url).pathname;if(p==="/publish"&&r.method==="POST"){for(const ws of this.ctx.getWebSockets()){try{const a=ws.deserializeAttachment();if(!a||Date.now()>a.until)ws.close(1008,"Reconnect");else ws.send('{"type":"refresh"}')}catch{try{ws.close(1011,"Reconnect")}catch{}}}return new Response("ok")}
 if(p==="/connect"&&r.headers.get("Upgrade")?.toLowerCase()==="websocket"){if(this.ctx.getWebSockets().length>=200)return new Response("Connection limit",{status:429});const pair=new WebSocketPair();const [client,server]=Object.values(pair);this.ctx.acceptWebSocket(server);server.serializeAttachment({until:Date.now()+120000});return new Response(null,{status:101,webSocket:client})}return new Response("Not found",{status:404})}
 webSocketMessage(ws){ws.close(1008,"Read-only channel")}
 webSocketClose(ws){try{ws.close(1000,"Closed")}catch{}}
 webSocketError(ws){try{ws.close(1011,"Reconnect")}catch{}}
}
export async function publish(env,tenant){if(!env.UPDATES||!tenant)return;try{await env.UPDATES.getByName(tenant).fetch("https://internal/publish",{method:"POST"})}catch{/* client polling reconciles missed events */}}
export function connect(env,tenant){return env.UPDATES.getByName(tenant).fetch("https://internal/connect",{headers:{Upgrade:"websocket"}})}
