/* U2-Net inference in a dedicated worker. No image is transmitted. */
'use strict';
const CDN='https://cdn.jsdelivr.net/npm/onnxruntime-web@1.17.3/dist/';
const MODEL='https://huggingface.co/edgetools/u2netp/resolve/25dee37ab19c5b6ad64ba6578eba63f1ae07720c/u2netp.onnx';
const SHA='309c8469258dda742793dce0ebea8e6dd393174f89934733ecc8b14c76f4ddd8';
self.onmessage=async({data})=>{
  try{
    const rgba=new Uint8ClampedArray(data.rgba),n=320*320;
    if(rgba.length!==4*n)throw new Error('Invalid input');
    self.postMessage({status:'Téléchargement du moteur et du modèle IA…'});
    importScripts(CDN+'ort.min.js');
    ort.env.wasm.wasmPaths=CDN;ort.env.wasm.numThreads=1;ort.env.wasm.proxy=false;
    const response=await fetch(MODEL,{credentials:'omit'});
    if(!response.ok)throw new Error('Model unavailable');
    const bytes=await response.arrayBuffer();
    const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),b=>b.toString(16).padStart(2,'0')).join('');
    if(hash!==SHA)throw new Error('Model checksum mismatch');
    self.postMessage({status:'Identification du sujet…'});
    const session=await ort.InferenceSession.create(bytes,{executionProviders:['wasm']});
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
    self.postMessage({mask:mask.buffer},[mask.buffer]);
    await session.release();
  }catch(e){self.postMessage({error:String(e?.message||e)});}
};
