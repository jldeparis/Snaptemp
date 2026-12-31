/* One-shot state machine and in-app arming/cancellation integration. */
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const a=require('../alignment.js');
const match={reliable:true,score:90,margin:.2,dx:0,dy:0,scale:1,width:144,height:100};
const scene=new Uint8Array(256).fill(100),moving=new Uint8Array(256).fill(150);
const gate=()=>new a.AutoGate(0);
const observe=(g,now,opts={})=>g.observe({now,frame:now/1000+1,result:match,scene,...opts});
let g=gate();
for(const t of [0,500,1000])assert.equal(observe(g,t).state,'holding');
assert.equal(observe(g,1500).state,'fire');
assert.equal(observe(g,2000).state,'spent');
for(const result of [{...match,score:81},{...match,reliable:false},{...match,margin:.03},{...match,dx:8},{...match,scale:1.15},{...match,method:'directional',angle:7.5},{...match,method:'directional',angle:NaN}]){
  g=gate();for(let t=0;t<=2500;t+=500)assert.equal(observe(g,t,{result}).state,'waiting');
}
g=gate();observe(g,0);observe(g,500);assert.equal(observe(g,1000,{scene:moving}).progress,0);assert.equal(observe(g,1500).progress,0);
g=gate();observe(g,0);assert.equal(observe(g,500,{frame:1}).state,'waiting');assert.equal(observe(g,1000).progress,0);
g=gate();observe(g,0);assert.equal(observe(g,2000).progress,0);
g=gate();assert.equal(observe(g,30000).state,'expired');assert.equal(observe(g,30500).state,'spent');
assert.equal(a.stableScene(scene,scene),true);assert.equal(a.stableScene(scene,moving),false);
assert.equal(a.sceneSignature(new Uint8Array(144*100*4).fill(100),144,100)[0],100);

const html=fs.readFileSync(require('node:path').join(__dirname,'../index.html'),'utf8');
let clock=0,captures=0,timers=0,dialog=false;
const track={readyState:'live',muted:false,enabled:true};const source={getVideoTracks:()=>[track]};
const els=new Map();const $=id=>{if(!els.has(id))els.set(id,{classList:{toggle(){}},setAttribute(){}});return els.get(id);};
const c={$,SnapAlignment:a,reference:{renderRevision:1},referenceVisible:true,referenceMode:'local',referencePose:{x:0,y:0,scale:1,angle:0},referenceJob:null,referenceAligning:false,
alignmentEnabled:false,alignmentTimer:null,alignmentTarget:null,perspectiveTarget:null,autoCapture:null,autoNotice:'',demo:false,stream:source,prefs:{mode:'photo',mirror:true},cameraEpoch:1,zoomRevision:0,busy:false,starting:false,
video:{readyState:2,videoWidth:144,videoHeight:100,currentTime:1},hasSource:()=>true,document:{visibilityState:'visible',querySelector:()=>dialog?{}:null},
performance:{now:()=>clock},setTimeout:()=>++timers,clearTimeout(){},take:immediate=>{assert.equal(immediate,true);assert.equal(c.autoCapture,null);captures++;}};
vm.createContext(c);vm.runInContext(html.slice(html.indexOf('function stopAlignmentTimer()'),html.indexOf('function syncReferencePreview()')),c);
const rgba=new Uint8Array(144*100*4).fill(100);
function arm(){c.toggleAutoCapture();assert.ok(c.autoCapture);}
function tick(t){clock=t;c.video.currentTime=t/1000+1;c.checkAutoCapture();return c.updateAutoCapture(match,rgba,144,100);}
arm();assert.equal(c.alignmentEnabled,true);
for(const t of [0,500,1000])assert.equal(tick(t),false);
assert.equal(tick(1500),true);assert.equal(captures,1);assert.equal(tick(2000),false);
for(const change of [
  ()=>{c.document.visibilityState='hidden';},()=>{dialog=true;},()=>{c.prefs.mode='gif';},()=>{c.referenceVisible=false;},
  ()=>{c.reference={renderRevision:1};},()=>{c.reference.renderRevision++;},()=>{c.zoomRevision++;},()=>{c.cameraEpoch++;},
  ()=>{c.referencePose.x=.1;},()=>{c.busy=true;},()=>{c.starting=true;},()=>{c.video.paused=true;},()=>{c.referenceJob={};},()=>{c.stream=null;},()=>{track.muted=true;}
]){
  c.document.visibilityState='visible';dialog=false;c.prefs.mode='photo';c.referenceVisible=true;c.referencePose.x=0;c.busy=false;c.starting=false;c.video.paused=false;c.referenceJob=null;c.stream=source;track.muted=false;
  arm();change();c.checkAutoCapture();assert.equal(c.autoCapture,null);
}
c.stream=source;track.muted=false;c.prefs.mode='gif';c.toggleAutoCapture();assert.equal(c.autoCapture,null);
c.prefs.mode='selfie';arm();c.toggleAutoCapture();assert.equal(c.autoCapture,null);
arm();const deadline=c.autoCapture.gate.deadline;assert.equal(tick(deadline),false);assert.equal(c.autoCapture,null);assert.equal(captures,1);
assert.ok(c.autoNotice.includes('délai'));
c.prefs.poseGuide=true;arm();
let start=clock;
for(const t of [0,500,1000,1500,2000]){clock=start+t;c.video.currentTime=clock/1000+1;c.checkAutoCapture();assert.equal(c.updateAutoCapture(match,rgba,144,100,false),false);}
assert.equal(captures,1);
start=clock+500;
for(const t of [0,500,1000,1500]){clock=start+t;c.video.currentTime=clock/1000+1;c.checkAutoCapture();assert.equal(c.updateAutoCapture(match,rgba,144,100,true),t===1500);}
assert.equal(captures,2);
const visual={...match,method:'perspective',margin:undefined,confidence:.9};
g=gate();for(const t of [0,500,1000,1500])assert.equal(observe(g,t,{result:visual}).state,t===1500?'fire':'holding');
g=gate();for(const t of [0,500,1000,1500])assert.equal(observe(g,t,{result:{...visual,confidence:.4}}).state,'waiting');
// Live contour observations cannot become fresh merely because the video keeps advancing.
c.prefs.poseGuide=false;arm();let t0=clock+500;
for(const t of [0,500,1000,1500]){
  clock=t0+t;c.video.currentTime=clock/1000+1;
  assert.equal(c.updateAutoCapture(match,rgba,144,100,false,{frame:c.video.currentTime,started:Date.now()-3000,scene}),false);
}
assert.equal(captures,2);c.clearAutoCapture();
g=gate();for(const t of [0,500,1000,1500])assert.equal(observe(g,t,{result:{...match,autoEvidence:false}}).state,'waiting');
// Robust presentation score and asynchronous projection cannot bypass strict capture checks.
g=gate();for(const t of [0,500,1000,1500])assert.equal(observe(g,t,{result:{...match,score:59,displayScore:90}}).state,'waiting');
c.prefs.poseGuide=true;arm();
for(const t of [0,500,1000,1500]){
  clock+=500;c.video.currentTime+=.5;
  assert.equal(c.updateAutoCapture(visual,null,144,100,true,{frame:c.video.currentTime,started:Date.now()-2000,scene}),false);
}
assert.equal(captures,2);c.clearAutoCapture();
arm();const preArm=c.autoCapture.armedAt-1;
for(const t of [0,500,1000,1500]){
  clock+=500;c.video.currentTime+=.5;
  assert.equal(c.updateAutoCapture(visual,null,144,100,true,{frame:c.video.currentTime,started:preArm,scene}),false);
}
assert.equal(captures,2);c.clearAutoCapture();
// A current tracked contour is still not an independent mask observation.
c.prefs.poseGuide=false;arm();
for(const t of [0,500,1000,1500]){
  clock+=500;c.video.currentTime+=.5;
  assert.equal(c.updateAutoCapture(match,null,144,100,false,{frame:c.video.currentTime,started:Date.now(),scene,tracked:true}),false);
}
assert.equal(captures,2);c.clearAutoCapture();
console.log('PASS: fresh stable frames, motion rejection, timeout, immediate one-shot capture, context invalidation and manual cancellation');
