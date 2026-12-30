/* U2-Net inference in a dedicated worker. No image is transmitted. */
'use strict';
const LOCAL=new URL('vendor/ai/',self.location.href).href;
const MODEL=LOCAL+'u2netp.onnx';
const SHA='309c8469258dda742793dce0ebea8e6dd393174f89934733ecc8b14c76f4ddd8';
let sessionPromise=null,outlineLoaded=false,running=false;
async function loadSession(){
  if(!sessionPromise)sessionPromise=(async()=>{
    self.postMessage({status:'Chargement du moteur IA local…'});
    importScripts(LOCAL+'ort.min.js');
    ort.env.wasm.wasmPaths=LOCAL;ort.env.wasm.numThreads=1;ort.env.wasm.proxy=false;
    const response=await fetch(MODEL,{credentials:'same-origin'});
    if(!response.ok)throw new Error('Model unavailable');
    const bytes=await response.arrayBuffer();
    const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),b=>b.toString(16).padStart(2,'0')).join('');
    if(hash!==SHA)throw new Error('Model checksum mismatch');
    self.postMessage({status:'Identification du sujet…'});
    return ort.InferenceSession.create(bytes,{executionProviders:['wasm']});
  })();
  return sessionPromise;
}
async function infer(rgba){
    const n=320*320;
    if(rgba.length!==4*n)throw new Error('Invalid input');
    const session=await loadSession();
    const mean=[.485,.456,.406],std=[.229,.224,.225],input=new Float32Array(3*n);
    let max=1;
    for(let i=0;i<n;i++)for(let c=0;c<3;c++)max=Math.max(max,rgba[i*4+c]);
    for(let i=0;i<n;i++)for(let c=0;c<3;c++)input[c*n+i]=(rgba[i*4+c]/max-mean[c])/std[c];
    const output=await session.run({[session.inputNames[0]]:new ort.Tensor('float32',input,[1,3,320,320])});
    const values=output[session.outputNames[0]].data;
    if(values.length!==n)throw new Error('Invalid output');
    let lo=Infinity,hi=-Infinity;
    for(const v of values){if(!Number.isFinite(v))throw new Error('Invalid inference');lo=Math.min(lo,v);hi=Math.max(hi,v);}
    const mask=new Uint8Array(n);
    if(hi-lo>1e-5)for(let i=0;i<n;i++)mask[i]=Math.round(255*(values[i]-lo)/(hi-lo));
    return mask;
}
self.onmessage=async({data})=>{
  if(running)return;
  running=true;
  try{
    const rgba=new Uint8ClampedArray(data.rgba);
    if(!data.live){
      const mask=await infer(rgba);
      self.postMessage({mask:mask.buffer},[mask.buffer]);
      const session=await sessionPromise;await session.release();sessionPromise=null;
      return;
    }
    const {mode,width,height,settings}=data;
    if(!['edges','local','ai'].includes(mode)||!Number.isInteger(width)||!Number.isInteger(height)||width<1||height<1||Math.max(width,height)>1024)throw new Error('Invalid live dimensions');
    if(!outlineLoaded){
      importScripts('reference.js?v=0.24.0','subject.js?v=0.8.0');
      outlineLoaded=true;
    }
    const source={rgba,width,height};let mask=null;
    if(mode==='ai')mask={width:320,height:320,data:await infer(rgba)};
    else{
      if(rgba.length!==width*height*4)throw new Error('Invalid live input');
      if(mode==='local')mask=SnapReference.localMask(rgba,width,height,SnapSubject);
    }
    const outline=SnapReference.outline(source,mode,settings,mask);
    self.postMessage({outline:outline.data.buffer,width,height,count:outline.count},[outline.data.buffer]);
  }catch(e){self.postMessage({error:String(e?.message||e)});}
  finally{running=false;}
};
