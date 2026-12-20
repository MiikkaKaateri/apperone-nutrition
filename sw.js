const PREFIX = "apperone-nutrition-v";
const CACHE = PREFIX + "11";
const files = ["./","index.html","style.css","viewport.js","nutrition.js","goals.js","energy.js","barcode.js","editor.js","planning.js","recipes.js","app.js","manifest.json",
  "nutrition-192.png","nutrition-512.png"].map(path=>new URL(path,self.registration.scope).href);

// Saman originin toinen sovellus voi poistaa välimuistin asennusten välillä.
async function ensureShell() {
  const cache = await caches.open(CACHE);
  const keys = new Set((await cache.keys()).map(request=>request.url));
  const missing = files.filter(url=>!keys.has(url));
  if (missing.length) await cache.addAll(missing.map(url=>new Request(url,{cache:"reload"})));
}
self.addEventListener("install",event=>{
  event.waitUntil(ensureShell().then(()=>self.skipWaiting()));
});
self.addEventListener("activate",event=>{
  event.waitUntil((async()=>{
    const names = await caches.keys();
    await Promise.all(names.filter(n=>n.startsWith(PREFIX) && n!==CACHE).map(n=>caches.delete(n)));
    await self.clients.claim();
  })());
});
self.addEventListener("message",event=>{
  if (event.data!=="nutrition-check") return;
  event.waitUntil(ensureShell().then(
    ()=>event.source.postMessage("nutrition-ready"),
    ()=>event.source.postMessage("nutrition-failed")
  ));
});
self.addEventListener("fetch",event=>{
  const url = new URL(event.request.url);
  url.search = "";
  if (event.request.method!=="GET" || !files.includes(url.href)) return;
  event.respondWith((async()=>{
    const cached = await caches.match(url.href,{cacheName:CACHE});
    return cached || fetch(event.request,{cache:"reload"});
  })());
});
