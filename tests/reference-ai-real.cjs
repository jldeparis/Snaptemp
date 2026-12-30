const fs=require('fs'),vm=require('vm'),path=require('path'),assert=require('node:assert/strict');
// Run with a directory containing the verified ONNX file, ORT bundle and SIMD WASM.
const dir=process.argv[2]&&!process.argv[2].startsWith('--')?process.argv[2]:path.join(__dirname,'../vendor/ai'),live=process.argv.includes('--live');
const root=path.join(__dirname,'..'),requests=[];
const ctx=vm.createContext({console,performance,crypto,URL,URLSearchParams,TextEncoder,TextDecoder,WebAssembly,Blob,Response,Request,Headers,ArrayBuffer,Uint8Array,Uint8ClampedArray,Uint32Array,Float32Array,Int32Array,Int8Array,Int16Array,Uint16Array,Float64Array,BigInt64Array,BigUint64Array,DataView,setTimeout,clearTimeout,setInterval,clearInterval,navigator:{hardwareConcurrency:4},location:{href:'https://jldeparis.github.io/Snaptemp/reference-ai.js',origin:'https://jldeparis.github.io'},fetch:async(url)=>{const u=String(url?.url||url);requests.push(u);assert.ok(u.startsWith('https://jldeparis.github.io/Snaptemp/vendor/ai/'),u);let name=new URL(u).pathname.split('/').pop();return new Response(fs.readFileSync(path.join(dir,name)),{status:200,headers:{'content-type':name.endsWith('.wasm')?'application/wasm':'application/octet-stream'}});}});
ctx.self=ctx;ctx.importScripts=(...urls)=>{for(const url of urls){const absolute=new URL(url,ctx.location.href);requests.push(absolute.href);assert.equal(absolute.origin,ctx.location.origin);const name=absolute.pathname.split('/').pop();const file=absolute.pathname.includes('/vendor/ai/')?path.join(dir,name):path.join(root,name);assert.ok(absolute.pathname.includes('/vendor/ai/')||['reference.js','subject.js'].includes(name));vm.runInContext(fs.readFileSync(file,'utf8'),ctx);}};
let complete;
ctx.postMessage=m=>{if(m.status)console.log(m.status);if(m.error||m.mask||m.outline)complete(m);};
async function send(data){const done=new Promise(r=>complete=r);await ctx.onmessage({data});const msg=await done;if(msg.error)throw Error(msg.error);return msg;}
vm.runInContext(fs.readFileSync(path.join(root,'reference-ai.js'),'utf8'),ctx);
const rgba=new Uint8ClampedArray(320*320*4);for(let y=0;y<320;y++)for(let x=0;x<320;x++){const i=4*(y*320+x),v=x>80&&x<235&&y>65&&y<245;rgba.set(v?[20,50,160,255]:[240,240,240,255],i);}
(async()=>{
  const t=Date.now();
  if(live){
    const settings={threshold:35,simplify:45,color:'#ff64c7'};
    const data={live:true,rgba:rgba.buffer,width:320,height:320,mode:'ai',settings};
    const first=await send(data),second=await send(data);
    assert.ok(first.count>0);assert.equal(second.count,first.count);
    assert.deepEqual(new Uint8Array(first.outline),new Uint8Array(second.outline));
    assert.equal(requests.filter(r=>r.endsWith('u2netp.onnx')).length,1);
    console.log('PASS REAL LIVE WORKER: two frames, one model load', {elapsedMs:Date.now()-t,outlinePixels:first.count});
  }else{
    const msg=await send({rgba:rgba.buffer}),mask=new Uint8Array(msg.mask);
    assert.equal(mask.length,102400);
    const result=require(path.join(root,'reference.js')).silhouette(mask,320,320,320,320);
    assert.ok(result.count>0);assert.ok(requests.some(r=>r.endsWith('u2netp.onnx')));assert.ok(requests.some(r=>r.endsWith('.wasm')));
    console.log('PASS REAL WORKER AND WASM', {elapsedMs:Date.now()-t,outlinePixels:result.count,requests});
  }
})().catch(e=>{console.error(e);process.exitCode=1;});
