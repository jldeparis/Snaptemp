/* Shared reference/live pipeline and bounded, cancellable live worker lifecycle. */
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const R=require('../reference.js'),S=require('../subject.js'),html=fs.readFileSync(require('node:path').join(__dirname,'../index.html'),'utf8');
const w=64,h=48,rgba=new Uint8ClampedArray(w*h*4);
for(let y=0;y<h;y++)for(let x=0;x<w;x++){
  const i=4*(y*w+x);rgba.set(x>=16&&x<48&&y>=12&&y<36?[255,255,255,255]:[0,0,0,255],i);
}
const settings={threshold:35,simplify:45,color:'#ff64c7'};
const mask=R.localMask(rgba,w,h,S);
const workerMessages=[],worker=vm.createContext({URL,ArrayBuffer,Uint8ClampedArray,Uint8Array,location:{href:'https://example.test/Snaptemp/reference-ai.js'},postMessage:d=>workerMessages.push(d)});
worker.self=worker;
worker.importScripts=(...urls)=>{for(const url of urls)vm.runInContext(fs.readFileSync(require('node:path').join(__dirname,'..',url.split('?')[0]),'utf8'),worker);};
vm.runInContext(fs.readFileSync(require('node:path').join(__dirname,'../reference-ai.js'),'utf8'),worker);
async function runWorker(mode,threshold){
  const prefs={...settings,threshold};
  await worker.onmessage({data:{live:true,rgba:rgba.buffer,width:w,height:h,mode,settings:prefs}});
  const r=workerMessages.pop();assert.ok(!r.error,r.error);assert.equal(r.width,w);assert.equal(r.height,h);
  const expected=R.outline({rgba,width:w,height:h},mode,prefs,mode==='local'?mask:null);
  assert.deepEqual(new Uint8ClampedArray(r.outline),expected.data);return r.count;
}
(async()=>{
  const low=await runWorker('edges',35),high=await runWorker('edges',100);assert.ok(low>0);assert.ok(high<=low);
  assert.ok(await runWorker('local',35)>0);
  const els=new Map(),timers=new Map(),workers=[];let n=0,painted=0;
  const $=id=>{if(!els.has(id))els.set(id,{style:{},classList:{toggle(){}},setAttribute(){},getContext(){return {createImageData:(w,h)=>({data:new Uint8ClampedArray(w*h*4)}),putImageData(){painted++;}}}});return els.get(id);};
  Object.assign($('cameraView'),{clientWidth:400,clientHeight:800});
  class Worker{constructor(url){assert.match(url,/reference-ai\.js\?v=0\.24\.0/);workers.push(this);}postMessage(data){this.last=data;this.sent=(this.sent||0)+1;}terminate(){this.dead=true;}}
  const c=vm.createContext({$,SnapReference:R,SnapAlignment:require('../alignment.js'),alignmentEnabled:false,ArrayBuffer,Uint8ClampedArray,Worker,reference:{renderRevision:1},referenceLoadId:1,referenceMode:'edges',refPrefs:{...settings,opacity:50},referenceJob:null,busy:false,starting:false,referenceAligning:false,hasSource:()=>true,demo:false,facing:'environment',prefs:{mirror:false},cameraEpoch:1,zoomRevision:0,video:{readyState:2,videoWidth:w,videoHeight:h,currentTime:1},demoCanvas:{width:640,height:480},document:{visibilityState:'visible',querySelector:()=>null,createElement:()=>({})},draw:()=>({getImageData:()=>({data:rgba.slice()})}),setTimeout:(fn,delay)=>{timers.set(++n,{fn,delay});return n;},clearTimeout:id=>timers.delete(id)});
  vm.runInContext(html.match(/let liveEnabled=.*;/)[0]+html.slice(html.indexOf('function stopLiveContours()'),html.indexOf('function stopAlignmentTimer()')),c);
  const tick=()=>{const [id,t]=timers.entries().next().value;timers.delete(id);t.fn();};
  vm.runInContext('liveEnabled=true;refreshLiveContours()',c);tick();assert.equal(workers.length,1);const first=workers[0];assert.deepEqual({...first.last.settings},{threshold:35,simplify:45,color:'#ff64c7'});
  c.video.currentTime=2;tick();assert.equal(first.sent,1,'no second frame while pending');
  const respond=worker=>worker.onmessage({data:{outline:new Uint8ClampedArray(w*h*4).buffer,width:w,height:h}});
  respond(first);assert.equal(painted,1);assert.equal(vm.runInContext('liveObservation.frame',c),1);assert.equal(vm.runInContext('liveObservation.map.length',c),w*h);assert.equal($('liveContourCanvas').hidden,false);assert.equal($('liveContourCanvas').style.top,'250px');assert.equal($('liveContourCanvas').style.opacity,'0.5');
  tick();assert.equal(first.sent,2);c.refPrefs.threshold=70;vm.runInContext('refreshLiveContours()',c);assert.equal(first.dead,true);assert.equal($('liveContourCanvas').hidden,true);respond(first);assert.equal(painted,1);tick();assert.equal(workers[1].last.settings.threshold,70);
  c.busy=true;vm.runInContext('refreshLiveContours()',c);assert.equal(workers[1].dead,true);assert.equal(timers.size,0);
  c.busy=false;vm.runInContext('refreshLiveContours()',c);tick();c.referenceMode='photo';vm.runInContext('refreshLiveContours()',c);assert.equal($('liveContours').hidden,true);assert.equal(workers[2].dead,true);
  c.referenceMode='edges';c.alignmentEnabled=true;vm.runInContext('liveEnabled=false;refreshLiveContours()',c);tick();respond(workers[3]);assert.equal($('liveContourCanvas').hidden,true);assert.ok(vm.runInContext('liveObservation',c));c.alignmentEnabled=false;vm.runInContext('refreshLiveContours()',c);assert.equal(workers[3].dead,true);
  assert.ok(!html.match(/function draw\(canvas\)\{[^\n]+/)[0].includes('liveContour'));
  console.log('PASS: identical contour algorithms and parameters, bounded frame queue, stale result rejection, fitted overlay and capture isolation');
})().catch(e=>{console.error(e);process.exitCode=1;});
