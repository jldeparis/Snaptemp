/* Versioned static-only cache. No media, user input, or third-party requests are cached. */
'use strict';
const VERSION='0.15.0';
const SCOPE=new URL(self.registration.scope);
const PREFIX='snaptempo-shell:'+SCOPE.pathname+':';
const CACHE=PREFIX+VERSION;
const FILES=[
  'index.html','manifest.webmanifest','icons/icon-192.png','icons/icon-512.png','icons/icon-512-maskable.png',
  'effects.js?v=0.8.0','subject.js?v=0.8.0','reference.js?v=0.11.0',
  'reference-ai.js?v=0.11.0','camera.js?v=0.14.0','pwa.js?v=0.15.0'
];
const URLS=FILES.map(path=>new URL(path,SCOPE).href);
const SHELL=URLS[0];
const ALLOWED=new Set(URLS);
self.addEventListener('install',event=>{
  event.waitUntil((async()=>{
    const cache=await caches.open(CACHE);
    try{
      await cache.addAll(URLS.map(url=>new Request(url,{cache:'reload',credentials:'same-origin'})));
      const html=await (await cache.match(SHELL)).text();
      if(!html.includes('name="snaptempo-version" content="'+VERSION+'"'))throw new Error('Shell version mismatch');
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
    return await cache.match(key)||fetch(request);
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
