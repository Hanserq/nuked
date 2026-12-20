import { readdirSync, writeFileSync } from "node:fs";
import { randomUUID } from "node:crypto";
const assets = [
  "/",
  "/index.html",
  "/manifest.webmanifest",
  "/192.png",
  "/512.png",
  ...readdirSync("dist/assets").map((x) => "/assets/" + x),
];
writeFileSync(
  "dist/sw.js",
  `
const version='nuked-${randomUUID()}', files=${JSON.stringify(assets)}
self.oninstall=e=>e.waitUntil(caches.open(version).then(c=>c.addAll(files)))
self.onactivate=e=>e.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('nuked-')&&k!==version).map(k=>caches.delete(k)))).then(()=>clients.claim()))
self.onfetch=e=>{
const u=new URL(e.request.url)
if(e.request.method!=='GET'||u.origin!==location.origin||!files.includes(u.pathname)||u.search)return
const cached=()=>caches.open(version).then(c=>c.match(u.pathname,{ignoreVary:true}))
if(u.pathname==='/'||u.pathname==='/index.html'){
 e.respondWith(fetch(e.request).then(async r=>r.ok?r:(await cached())||r).catch(cached))
}else{
 e.respondWith(cached().then(r=>r||fetch(e.request)))
}
}`,
);
