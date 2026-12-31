/* Exercise the actual hybrid UI lifecycle, including stale replies and loss. */
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const A=require('../alignment.js'),F=require('../contour-flow.js'),w=48,h=64,html=fs.readFileSync(require('node:path').join(__dirname,'../index.html'),'utf8');
const workers=[];
class Worker{
  constructor(url){assert.match(url,/contour-flow-worker\.js\?v=0\.28\.0/);this.messages=[];workers.push(this);}
  postMessage(data){this.messages.push(structuredClone(data));}
  terminate(){this.dead=true;}
  respond(data){this.onmessage({data});}
}
function canvas(){
  const c={width:w,height:h};let painted=0;
  c.getContext=()=>({drawImage(){painted++;},setTransform(...m){c.transform=m;},resetTransform(){},getImageData(){const data=new Uint8ClampedArray(c.width*c.height*4);data[4*(10*c.width+12)+3]=255;return {data};}});
  c.painted=()=>painted;return c;
}
const file=canvas(),dst=canvas(),rawMap=new Uint8Array(w*h);rawMap[20*w+20]=1;
const now=Date.now(),raw={key:'same',w,h,map:rawMap,started:now-1400,receivedAt:now,frame:1};
const c=vm.createContext({Worker,SnapAlignment:A,SnapFlow:F,referenceMode:'ai',liveKey:'same',liveObservation:raw,liveFrameAt:now,liveHasFrame:true,liveContourKey:()=>c.liveKey,liveContourActive:()=>true,refreshLiveContours(){},$:()=>dst,document:{createElement:canvas},draw:()=>({getImageData:()=>({data:new Uint8ClampedArray(320*320*4)})}),demo:false,video:{currentTime:3}});
vm.runInContext(html.slice(html.indexOf('function hybridState()'),html.indexOf('function liveContourActive()')),c);
c.seedHybridContour(raw,new Uint8Array(w*h),file);assert.equal(workers.length,1);
const worker=workers[0],gen=worker.messages[0].generation;
assert.equal(worker.messages[0].kind,'seed');
c.hybridTick();assert.equal(worker.messages.length,1,'wait for seed');
worker.respond({kind:'seed',generation:gen,valid:true});c.hybridTick();c.hybridTick();assert.equal(worker.messages.length,2,'only one tracking job');
let job=worker.messages[1];assert.equal(job.kind,'track');
worker.respond({kind:'track',id:job.id,generation:gen,valid:true,transform:[1,0,0,1,1,2],confidence:.9,ms:10});
assert.equal(c.liveObservation.tracked,true);assert.equal(c.liveObservation.frame,3);assert.ok(c.liveObservation.started>raw.started);
assert.equal(c.liveObservation.map[10*w+12],1,'Search map is reduced from the actually painted raster');
assert.deepEqual(dst.transform,[1,0,0,1,1,2]);
c.hybridTick();assert.equal(worker.messages.length,2,'same video image is not processed twice');
c.video.currentTime=4;c.hybridTick();job=worker.messages.at(-1);
worker.respond({kind:'track',id:job.id,generation:gen,valid:false,reason:'matches'});
assert.equal(c.liveObservation,raw);assert.equal(c.hybridState().valid,false);assert.equal(c.hybridState().ready,false);
c.video.currentTime=5;c.hybridTick();assert.equal(worker.messages.length,3,'loss waits for a new AI seed');
const raw2={...raw,started:Date.now()-100,frame:4};c.seedHybridContour(raw2,new Uint8Array(w*h),file);
worker.respond({kind:'track',id:job.id,generation:gen,valid:true,transform:[1,0,0,1,0,0],confidence:1,ms:1});assert.equal(c.liveObservation,raw);
c.stopHybridContour();assert.equal(worker.dead,true);
worker.respond({kind:'seed',generation:gen+1,valid:true});assert.equal(c.hybridState().ready,false);
console.log('PASS: hybrid overlay/Search raster identity, bounded jobs, frame timestamps, loss rollback, old-generation rejection and worker teardown');
