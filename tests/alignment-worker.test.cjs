/* Run actual worker code with deterministic geometry and measure real CPU time. */
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const A=require('../alignment.js'),w=120,h=144;
function scene(dx=0,dy=0){
  const map=new Uint8Array(w*h);
  const corners=[[35,16],[93,16],[93,50],[99,50],[98,113],[77,113],[77,120],[31,120],[31,63],[35,63],[35,16]];
  for(let i=1;i<corners.length;i++){
    const [x,y]=corners[i-1],[u,v]=corners[i],n=Math.ceil(Math.hypot(u-x,v-y));
    for(let j=0;j<=n;j++){const a=Math.round(x+(u-x)*j/n)+dx,b=Math.round(y+(v-y)*j/n)+dy;if(a>=0&&a<w&&b>=0&&b<h)map[b*w+a]=1;}
  }
  return map;
}
const messages=[];let clock=0,offset=performance.now();
const context=vm.createContext({performance:{now:()=>clock+performance.now()-offset},Uint8Array,Uint16Array,Uint8ClampedArray,Float32Array,postMessage:d=>messages.push(d)});
context.self=context;
context.importScripts=(...names)=>{assert.deepEqual(names,['alignment.js?v=0.27.2','perspective.js?v=0.27.2']);context.SnapAlignment=A;context.SnapPerspective=require('../perspective.js');};
vm.runInContext(fs.readFileSync(path.join(__dirname,'../alignment-worker.js'),'utf8'),context);
const points=A.sample(scene(),w,h);
function job(id,map,forceGlobal=false){
  context.onmessage({data:{kind:'shape',id,points,map,w,h,deform:true,shape:true,forceGlobal}});
  const r=messages.pop();assert.equal(r.id,id);assert.ok(!r.error);return r;
}
let initial=job(1,scene(5,2));assert.equal(initial.mode,'global');assert.equal(initial.result.reliable,true);
const local=job(2,scene(6,3));assert.equal(local.mode,'local');assert.equal(local.result.reliable,true);assert.equal(local.result.autoEvidence,false);
assert.ok(Math.abs(local.result.dx-6)<=2&&Math.abs(local.result.dy-3)<=2);
let forced=job(3,scene(),true);assert.equal(forced.mode,'global');assert.equal(forced.result.score,100);
clock+=1500;
const periodic=job(4,scene(1,1));assert.equal(periodic.mode,'global');
const lost=job(5,new Uint8Array(w*h));assert.equal(lost.mode,'global');assert.equal(lost.result.reliable,false);
const recovered=job(6,scene(2,-2));assert.equal(recovered.mode,'global');assert.equal(recovered.result.reliable,true);
const rgba=new Uint8ClampedArray(w*h*4);
context.onmessage({data:{kind:'pose',id:7,rgba,w,h,target:{features:[],evidence:null}}});
const pose=messages.pop();assert.equal(pose.id,7);assert.equal(pose.geometry,null);assert.ok(!pose.error);
console.log('PASS: worker global/local cycle, forced global, timeout revalidation, loss/recovery, pose path and strict auto evidence');
console.log('Synthetic CPU timings: global '+initial.ms.toFixed(1)+' ms; local '+local.ms.toFixed(1)+' ms (not Android latency)');
