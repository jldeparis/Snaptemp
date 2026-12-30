/* Exercise versioned precaching, offline navigation and cache isolation with simulated CacheStorage. */
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const root=path.resolve(__dirname,'..'),scope='https://example.test/Snaptemp/';
const html=fs.readFileSync(path.join(root,'index.html'),'utf8'),code=fs.readFileSync(path.join(root,'sw.js'),'utf8');
const manifest=JSON.parse(fs.readFileSync(path.join(root,'manifest.webmanifest'),'utf8'));
assert.equal(manifest.display,'standalone');assert.equal(new URL(manifest.start_url,scope).href,scope);assert.equal(new URL(manifest.scope,scope).href,scope);
assert.match(html,/rel="manifest" href="manifest.webmanifest"/);assert.match(html,/name="snaptempo-version" content="0.23.0"/);assert.match(html,/id="pwaSettings"/);assert.match(html,/connect-src 'self'/);
for(const icon of manifest.icons){const bytes=fs.readFileSync(path.join(root,icon.src)),[w,h]=icon.sizes.split('x').map(Number);assert.equal(bytes.readUInt32BE(16),w);assert.equal(bytes.readUInt32BE(20),h);}
assert.ok(manifest.icons.some(i=>i.purpose==='maskable'));
function simulate({badVersion=false,missing=false,corrupt=false}={}){
  const events=new Map(),storage=new Map(),traffic=[];let offline=false,claimed=false;
  const network=async(req)=>{
    const url=typeof req==='string'?req:req.url;traffic.push(url);if(offline)throw new Error('Offline');
    const relative=new URL(url).pathname.slice('/Snaptemp/'.length),file=path.join(root,relative);
    if(missing&&relative==='camera.js')return new Response('missing',{status:404});
    const bytes=fs.readFileSync(file);
    if(corrupt&&relative==='vendor/ai/u2netp.onnx')bytes[0]^=255;
    return new Response(badVersion&&relative==='index.html'?html.replace('content="0.23.0"','content="0.14.0"'):bytes);
  };
  const caches={async open(name){if(!storage.has(name))storage.set(name,new Map());const map=storage.get(name);return {
    async addAll(requests){const pairs=await Promise.all(requests.map(async req=>{const response=await network(req);if(!response.ok)throw Error('Missing resource');return [req.url,response];}));for(const [url,response] of pairs)map.set(url,response);},
    async match(key){return map.get(typeof key==='string'?key:key.url)?.clone();}
  };},async keys(){return Array.from(storage.keys());},async delete(name){return storage.delete(name);}};
  const self={registration:{scope},clients:{async claim(){claimed=true;}},addEventListener:(type,fn)=>events.set(type,fn)};
  vm.runInNewContext(code,{self,caches,URL,Request,Response,crypto:require('node:crypto').webcrypto,fetch:network});
  const fire=async(type,request={})=>{let waiting,result;events.get(type)({...request,waitUntil:p=>{waiting=p;},respondWith:p=>{result=p;}});if(waiting)await waiting;return result?await result:undefined;};
  return {storage,traffic,caches,fire,offline:()=>{offline=true;},claimed:()=>claimed};
}
(async()=>{
  const s=simulate();await s.caches.open('another-application');await s.caches.open('snaptempo-shell:/Other/:0.14.0');await s.caches.open('snaptempo-shell:/Snaptemp/:0.14.0');
  await s.fire('install');const name='snaptempo-shell:/Snaptemp/:0.23.0',entries=s.storage.get(name);
  assert.equal(entries.size,17);assert.ok([...entries.keys()].every(url=>url.startsWith(scope)));
  assert.equal(s.claimed(),false);await s.fire('activate');assert.equal(s.claimed(),true);
  assert.ok(s.storage.has('another-application'));assert.ok(s.storage.has('snaptempo-shell:/Other/:0.14.0'));assert.ok(!s.storage.has('snaptempo-shell:/Snaptemp/:0.14.0'));
  s.offline();const count=s.traffic.length;
  for(const url of [scope,scope+'?offline=1',scope+'index.html?v=0.23.0']){const result=await s.fire('fetch',{request:{url,method:'GET',mode:'navigate'}});assert.match(await result.text(),/name="snaptempo-version" content="0.23.0"/);}
  for(const url of entries.keys()){assert.ok(await s.fire('fetch',{request:{url,method:'GET',mode:'cors'}}));}
  assert.equal(s.traffic.length,count);
  for(const request of [{url:scope+'index.html',method:'POST'},{url:'https://remote.test/model.onnx',method:'GET'},{url:scope+'unknown.jpg',method:'GET'},{url:scope+'karateoke/',method:'GET',mode:'navigate'},{url:scope+'camera.js?v=wrong',method:'GET'}])assert.equal(await s.fire('fetch',{request}),undefined);
  let report;await s.fire('message',{data:{type:'SNAPTEMPO_CACHE_STATUS'},ports:[{postMessage:value=>{report=value;}}]});assert.equal(report.ready,true);assert.equal(report.count,17);assert.equal(report.version,'0.23.0');
  entries.delete(scope+'camera.js?v=0.14.0');await s.fire('message',{data:{type:'SNAPTEMPO_CACHE_STATUS'},ports:[{postMessage:value=>{report=value;}}]});assert.equal(report.ready,false);
  for(const options of [{badVersion:true},{missing:true},{corrupt:true}]){const failed=simulate(options);await failed.caches.open('snaptempo-shell:/Snaptemp/:0.14.0');await assert.rejects(failed.fire('install'));assert.equal(failed.storage.has(name),false);assert.equal(failed.storage.has('snaptempo-shell:/Snaptemp/:0.14.0'),true);}
  console.log('PASS: PWA manifest and PNG dimensions, atomic precache, version mismatch, missing resource, corrupted AI model, offline reload, strict static allowlist, cache scope isolation and status');
})().catch(err=>{console.error(err);process.exitCode=1;});
