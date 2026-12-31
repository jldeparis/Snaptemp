/* Versioned static-only cache. No media, user input, or third-party requests are cached. */
'use strict';
const VERSION='0.28.0';
const SCOPE=new URL(self.registration.scope);
const PREFIX='snaptempo-shell:'+SCOPE.pathname+':';
const CACHE=PREFIX+VERSION;
const AI_HASHES={
  "vendor/ai/ort.min.js": "88490a46ffcbdb497d7c11402f6b6d39a97f00185f641f0d0a946556ce931752",
  "vendor/ai/ort-wasm-simd.wasm": "6783fcd6647ce1b426a527c31412a9c40894552faa609e9c931b3239a3438071",
  "vendor/ai/ort-wasm.wasm": "969afd00c79afead28a90b6acd01bd64abe4b5ac8bc9650c3dee3aefc6e0cea6",
  "vendor/ai/u2netp.onnx": "309c8469258dda742793dce0ebea8e6dd393174f89934733ecc8b14c76f4ddd8"
};
const FILES=[
  'index.html','manifest.webmanifest','icons/icon-192.png','icons/icon-512.png','icons/icon-512-maskable.png',
  'effects.js?v=0.8.0','subject.js?v=0.8.0','reference.js?v=0.24.0','alignment.js?v=0.28.0','perspective.js?v=0.28.0',
  'alignment-worker.js?v=0.28.0','contour-flow.js?v=0.28.0','contour-flow-worker.js?v=0.28.0','reference-ai.js?v=0.24.0','camera.js?v=0.14.0','pwa.js?v=0.28.0',...Object.keys(AI_HASHES)
];
const URLS=FILES.map(path=>new URL(path,SCOPE).href);
const SHELL=URLS[0];
const ALLOWED=new Set(URLS);
const AI_URL_HASHES=new Map(Object.entries(AI_HASHES).map(([path,hash])=>[new URL(path,SCOPE).href,hash]));
async function verifyAI(response,expected){
  if(!response?.ok)throw new Error('Missing local AI asset');
  const bytes=await response.arrayBuffer();
  const actual=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),b=>b.toString(16).padStart(2,'0')).join('');
  if(actual!==expected)throw new Error('Local AI checksum mismatch');
}
self.addEventListener('install',event=>{
  event.waitUntil((async()=>{
    const cache=await caches.open(CACHE);
    try{
      await cache.addAll(URLS.map(url=>new Request(url,{cache:'reload',credentials:'same-origin'})));
      const html=await (await cache.match(SHELL)).text();
      if(!html.includes('name="snaptempo-version" content="'+VERSION+'"'))throw new Error('Shell version mismatch');
      for(const [url,hash] of AI_URL_HASHES)await verifyAI(await cache.match(url),hash);
    }catch(error){await caches.delete(CACHE);throw error;}
  })());
});
// Let an existing session finish naturally before a new worker takes over.
self.addEventListener('activate',event=>{
  event.waitUntil((async()=>{
    const keys=await caches.keys();
    await Promise.all(keys.filter(key=>key.startsWith(PREFIX)&&key!==CACHE).map(key=>caches.delete(key)));
    await self.clients.claim();
  })());
});
self.addEventListener('fetch',event=>{
  const request=event.request;
  if(request.method!=='GET')return;
  const url=new URL(request.url);
  if(url.origin!==SCOPE.origin)return;
  const shellNavigation=request.mode==='navigate'&&(url.pathname===SCOPE.pathname||url.pathname===new URL(SHELL).pathname);
  if(!shellNavigation&&!ALLOWED.has(url.href))return;
  const key=shellNavigation?SHELL:url.href;
  event.respondWith((async()=>{
    const cache=await caches.open(CACHE);
    const cached=await cache.match(key);if(cached)return cached;
    const response=await fetch(request);
    if(AI_URL_HASHES.has(key))await verifyAI(response.clone(),AI_URL_HASHES.get(key));
    return response;
  })());
});
self.addEventListener('message',event=>{
  if(event.data?.type!=='SNAPTEMPO_CACHE_STATUS'||!event.ports?.[0])return;
  const port=event.ports[0];
  event.waitUntil((async()=>{
    try{
      const cache=await caches.open(CACHE);
      const files=await Promise.all(URLS.map(url=>cache.match(url)));
      port.postMessage({version:VERSION,ready:files.every(Boolean),count:files.filter(Boolean).length,total:URLS.length});
    }catch{port.postMessage({version:VERSION,ready:false});}
  })());
});
