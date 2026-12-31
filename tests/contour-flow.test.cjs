/* Sparse frame-to-anchor flow: motion, occlusion, deformation and rejection. */
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const F=require('../contour-flow.js'),w=96,h=144,N=w*h,map=new Uint8Array(N);
let rng=29;
const raw=Uint8Array.from({length:N},()=>{rng=(Math.imul(rng,1664525)+1013904223)>>>0;return rng>>>24;});
const im=new Uint8Array(N);
for(let y=1;y<h-1;y++)for(let x=1;x<w-1;x++){let v=0;for(let j=-1;j<=1;j++)for(let i=-1;i<=1;i++)v+=raw[(y+j)*w+x+i]*(i===0&&j===0?8:1);im[y*w+x]=v/16;}
for(let y=19;y<=119;y++)for(let x=20;x<=79;x++)if(x===20||x===79||y===19||y===119)map[y*w+x]=1;
function warp(m,occlude=false){
  const [a,b,c,d,tx,ty]=m,det=a*d-b*c,out=new Uint8Array(N);
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
    const u=(d*(x-tx)-c*(y-ty))/det,v=(-b*(x-tx)+a*(y-ty))/det,ix=Math.floor(u),iy=Math.floor(v),fx=u-ix,fy=v-iy;
    if(ix>=0&&iy>=0&&ix<w-1&&iy<h-1)out[y*w+x]=(1-fy)*((1-fx)*im[iy*w+ix]+fx*im[iy*w+ix+1])+fy*((1-fx)*im[(iy+1)*w+ix]+fx*im[(iy+1)*w+ix+1]);
    if(occlude&&x<40&&y<55)out[y*w+x]=127;
  }
  return out;
}
const a=F.seed(im,map,w,h);assert.ok(a&&a.points.length>=20);
let t=performance.now(),q=F.track(a,warp([1,0,0,1,5,4],true)),global=performance.now()-t;
assert.ok(q.valid,JSON.stringify(q));assert.ok(Math.abs(q.transform[4]-5)<1);assert.ok(Math.abs(q.transform[5]-4)<1);
t=performance.now();const next=F.track(a,warp([1,0,0,1,7,5]),q.transform),local=performance.now()-t;
assert.ok(next.valid,JSON.stringify(next));assert.ok(Math.abs(next.transform[4]-7)<1&&Math.abs(next.transform[5]-5)<1);
const affine=[1.035,.035,-.025,.965,2,1],deformed=F.track(a,warp(affine),[1,0,0,1,2,1]);
assert.ok(deformed.valid,JSON.stringify(deformed));for(const p of [[20,19],[79,119],[48,72]]){
  const v=F.apply(deformed.transform,...p),e=F.apply(affine,...p);assert.ok(Math.hypot(v[0]-e[0],v[1]-e[1])<2.5);
}
assert.equal(F.track(a,new Uint8Array(N).fill(127),q.transform).valid,false);
assert.equal(F.seed(new Uint8Array(N),map,w,h),null);
assert.equal(F.seed(im,new Uint8Array(N),w,h),null);
const tiles=new Uint8Array(N);for(let y=0;y<h;y++)for(let x=0;x<w;x++)tiles[y*w+x]=(x%8<4)===(y%8<4)?220:30;
const repeated=F.seed(tiles,map,w,h);assert.ok(repeated);assert.equal(F.track(repeated,tiles).valid,false,'ambiguous repeating texture must not be trusted');
const rgba=new Uint8ClampedArray(16*16*4);for(let i=0;i<rgba.length;i+=4)rgba.set([128,128,128,255],i);assert.ok(F.gray(rgba,16,16,8,8).every(v=>v===128));
const messages=[],c=vm.createContext({SnapFlow:F,performance,postMessage:d=>messages.push(structuredClone(d)),importScripts(){}});c.self=c;
vm.runInContext(fs.readFileSync(require('node:path').join(__dirname,'../contour-flow-worker.js'),'utf8'),c);
const send=d=>c.onmessage({data:structuredClone(d)});
send({kind:'seed',generation:1,gray:im,map,w,h});assert.equal(messages.pop().valid,true);
send({kind:'track',id:1,generation:1,gray:warp([1,0,0,1,4,3])});assert.equal(messages.pop().valid,true);
send({kind:'track',id:2,generation:1,gray:new Uint8Array(N)});assert.equal(messages.pop().valid,false);
send({kind:'track',id:3,generation:1,gray:im});assert.equal(messages.pop().valid,false,'loss must require an independent AI seed');
send({kind:'seed',generation:2,gray:im,map,w,h});assert.equal(messages.pop().valid,true);
send({kind:'track',id:4,generation:1,gray:im});assert.equal(messages.length,0,'old generation must not produce a result');
send({kind:'track',id:5,generation:2,gray:im});assert.equal(messages.pop().valid,true);
console.log('PASS: frame-to-anchor translation, partial occlusion, affine displacement, flat and repetitive scene rejection, real worker generation/loss handling');
console.log('Synthetic flow timings: initial '+global.toFixed(1)+' ms; local '+local.toFixed(1)+' ms (Node, not phone).');
