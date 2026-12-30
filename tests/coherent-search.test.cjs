/* Coherent silhouette registration: shared alpha maps, partial occlusions and freshness. */
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const A=require('../alignment.js'),R=require('../reference.js'),w=120,h=144,sw=w*4,sh=h*4;
function outline(dx=0,dy=0,cut=false,extra=false){
  const mask=new Uint8Array(sw*sh);
  for(let y=0;y<sh;y++)for(let x=0;x<sw;x++){
    const u=x/4-dx,v=y/4-dy;
    const inside=(u>=35&&u<96&&v>=15&&v<65)||(u>=32&&u<99&&v>=65&&v<119)||(u>=29&&u<101&&v>=65&&v<69);
    const notch=cut&&u<40&&v>93&&v<111;
    if(inside&&!notch||extra&&u>16&&u<30&&v>95&&v<120)mask[y*sw+x]=255;
  }
  return A.reduceAlpha(R.silhouette(mask,sw,sh,sw,sh,35,0).data,sw,sh,w,h);
}
const ref=outline(),p=A.sample(ref,w,h),perfect=A.match(p,ref,w,h,true,true);
assert.equal(perfect.reliable,true);assert.equal(perfect.score,100);assert.equal(perfect.autoEvidence,true);
for(const [dx,dy,cut,extra] of [[3,2,true,false],[4,-2,true,true],[12,-5,false,false]]){
  const q=A.match(p,outline(dx,dy,cut,extra),w,h,true,true);
  assert.equal(q.reliable,true);assert.ok(Math.abs(q.dx-dx)<=2&&Math.abs(q.dy-dy)<=2);
  assert.ok(q.coverage>=.60&&q.best>=85);assert.ok(q.score<82);
}
const matrix=[1.12,0,0,.89],warped=new Uint8Array(w*h);
for(let y=0;y<h;y++)for(let x=0;x<w;x++)if(ref[y*w+x]){
  const xx=Math.round(65+matrix[0]*(x-65)),yy=Math.round(65+matrix[3]*(y-65));
  if(xx>=0&&xx<w&&yy>=0&&yy<h)warped[yy*w+xx]=1;
}
const deformed=A.match(p,warped,w,h,true,true);assert.ok(deformed.deformation);assert.equal(deformed.deformation.ready,false);assert.ok(deformed.deformation.outline[0].x>1.05);
assert.equal(A.match(p,new Uint8Array(w*h),w,h,true,true).reliable,false);
const rgba=new Uint8ClampedArray(16*16*4);rgba[(5*16+7)*4+3]=255;
assert.equal(A.reduceAlpha(rgba,16,16,4,4)[5],1);assert.equal(A.reduceAlpha(rgba,16,16,4,4).reduce((s,v)=>s+v,0),1);
// The search consumes the exact worker observation, caches it and invalidates on key changes.
const html=fs.readFileSync(require('node:path').join(__dirname,'../index.html'),'utf8');
assert.match(html,/<dialog id="settings">[^]*?<button id="openAlignmentDiagnostics"[^>]*>Diagnostic du cadrage<\/button>[^]*?<\/dialog>/);
const workers=[];
class Worker{
  constructor(url){assert.match(url,/alignment-worker\.js\?v=0\.27\.1/);workers.push(this);}
  postMessage(data){assert.equal(data.map,ref);assert.equal(data.points,p);assert.equal(data.shape,true);this.request=data;this.calls=(this.calls||0)+1;}
  terminate(){this.dead=true;}
  respond(){this.onmessage({data:{id:this.request.id,kind:'shape',result:perfect,ms:25,mode:'global'}});}
}
const obs={key:'same',map:ref,w,h,started:Date.now(),receivedAt:Date.now()};
const c=vm.createContext({Worker,liveObservation:obs,liveKey:'same',liveContourKey:()=>c.liveKey,alignmentActive:()=>true,referenceMode:'ai',referencePose:{x:0,y:0,scale:1,angle:0},prefs:{poseGuide:true},getAlignmentTarget:()=>p,autoCapture:null});
vm.runInContext(html.slice(html.indexOf('function searchState()'),html.indexOf('function alignmentActive()'))+html.slice(html.indexOf('function measureContourAlignment()'),html.indexOf('function renderAlignmentDirection(')),c);
assert.equal(c.measureContourAlignment().result.reason,'search-pending');c.measureContourAlignment();assert.equal(workers[0].calls,1);
workers[0].respond();assert.equal(c.measureContourAlignment().observation,obs);assert.equal(workers[0].calls,1);
const separate=c.geometricWorker(c.geometricKey(),'pose');assert.notEqual(separate.poseWorker,separate.worker);
separate.poseWorker.onerror({message:'test pose failure'});assert.equal(separate.poseFailed,true);assert.equal(separate.failed,false);
assert.equal(c.measureContourAlignment().observation,obs);
c.referencePose.x=.1;assert.equal(c.measureContourAlignment().result.reason,'search-pending');assert.equal(workers[0].dead,true);assert.equal(workers[2].calls,1);
workers[0].respond();assert.equal(c.measureContourAlignment().result.reason,'search-pending');
workers[2].respond();assert.equal(c.measureContourAlignment().observation,obs);
c.liveObservation=null;assert.equal(c.measureContourAlignment().observation,obs,'retain advisory result while extraction is slow');c.liveObservation=obs;
c.liveKey='changed';assert.equal(c.measureContourAlignment().result.reason,'contour-pending');
c.liveKey='same';obs.receivedAt=Date.now()-6000;assert.equal(c.measureContourAlignment().result.reason,'contour-pending');
c.stopGeometricSearch();assert.equal(workers[2].dead,true);
assert.ok(A.match(p,outline(3,2,true,false),w,h,true,true).displayScore>A.match(p,outline(3,2,true,false),w,h,true,true).score);
console.log('PASS: shared thin alpha contours, shifted/occluded silhouettes, affine ellipse, stale/context rejection and asynchronous cached registration');
