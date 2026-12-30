const fs=require('fs'),vm=require('vm'),path=require('path'),assert=require('node:assert/strict');
// Run with a directory containing the verified ONNX file, ORT bundle and SIMD WASM.
const dir=process.argv[2];if(!dir)throw new Error('Usage: node tests/reference-ai-real.cjs <asset-directory>');
const root=path.join(__dirname,'..'),requests=[];
const ctx=vm.createContext({console,performance,crypto,URL,URLSearchParams,TextEncoder,TextDecoder,WebAssembly,Blob,Response,Request,Headers,ArrayBuffer,Uint8Array,Uint8ClampedArray,Uint32Array,Float32Array,Int32Array,Int8Array,Int16Array,Uint16Array,Float64Array,BigInt64Array,BigUint64Array,DataView,setTimeout,clearTimeout,setInterval,clearInterval,navigator:{hardwareConcurrency:4},location:{href:'https://jldeparis.github.io/Snaptemp/reference-ai.js',origin:'https://jldeparis.github.io'},fetch:async(url)=>{const u=String(url?.url||url);requests.push(u);let name=new URL(u).pathname.split('/').pop();return new Response(fs.readFileSync(path.join(dir,name)),{status:200,headers:{'content-type':name.endsWith('.wasm')?'application/wasm':'application/octet-stream'}});}});
ctx.self=ctx;ctx.importScripts=url=>{requests.push(url);vm.runInContext(fs.readFileSync(path.join(dir,new URL(url).pathname.split('/').pop()),'utf8'),ctx);};
let complete;const done=new Promise(r=>complete=r);
ctx.postMessage=m=>{if(m.status)console.log(m.status);if(m.error||m.mask)complete(m);};
vm.runInContext(fs.readFileSync(path.join(root,'reference-ai.js'),'utf8'),ctx);
const rgba=new Uint8ClampedArray(320*320*4);for(let y=0;y<320;y++)for(let x=0;x<320;x++){const i=4*(y*320+x),v=x>80&&x<235&&y>65&&y<245;rgba.set(v?[20,50,160,255]:[240,240,240,255],i);}
(async()=>{const t=Date.now();await ctx.onmessage({data:{rgba:rgba.buffer}});const msg=await done;if(msg.error){console.error(msg.error,requests);process.exitCode=1;return;}const mask=new Uint8Array(msg.mask);assert.equal(mask.length,102400);const result=require(path.join(root,'reference.js')).silhouette(mask,320,320,320,320);assert.ok(result.count>0);console.log('PASS REAL WORKER AND WASM', {elapsedMs:Date.now()-t,outlinePixels:result.count,requests});})().catch(e=>{console.error(e);process.exitCode=1;});
