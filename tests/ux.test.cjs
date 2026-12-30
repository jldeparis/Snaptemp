/* Exercise the new grid geometry, authorized resume and native pinch independently of reference alignment. */
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const html=fs.readFileSync(require('node:path').join(__dirname,'../index.html'),'utf8');
const gridCode=html.slice(html.indexOf('function updateCaptureGrid(){'),html.indexOf('function refresh(){'));
const grid={style:{}},view={clientWidth:400,clientHeight:800};
const context=vm.createContext({$:id=>id==='captureGrid'?grid:view,prefs:{grid:true},busy:false,demo:false,demoCanvas:{},video:{videoWidth:400,videoHeight:300},hasSource:()=>true});
vm.runInContext(gridCode+';updateCaptureGrid();',context);
assert.equal(grid.hidden,false);assert.deepEqual(grid.style,{left:'0px',top:'250px',width:'400px',height:'300px'});
view.clientWidth=800;view.clientHeight=400;vm.runInContext('updateCaptureGrid()',context);assert.equal(grid.style.top,'0px');assert.equal(grid.style.height,'400px');
vm.runInContext('busy=true;updateCaptureGrid()',context);assert.equal(grid.hidden,true);
vm.runInContext('busy=false;prefs.grid=false;updateCaptureGrid()',context);assert.equal(grid.hidden,true);
const handlers=new Map(),values=[],track={};
let permission='prompt',queries=0,opens=0;
const gestureCode=html.slice(html.indexOf('// Native pinch zoom'),html.indexOf('resumeAuthorizedCamera();'));
const c=vm.createContext({refView:{addEventListener:(type,fn)=>handlers.set(type,fn)},busy:false,starting:false,referenceAligning:false,stream:{getVideoTracks:()=>[track]},SnapCamera:{zoomRange:()=>({min:1,max:4,value:2})},applyCameraZoom:value=>values.push(value),window:{addEventListener(){}},video:{addEventListener(){}},updateCaptureGrid(){},prefs:{autoCamera:false},navigator:{permissions:{async query(){queries++;return {state:permission};}}},document:{visibilityState:'visible',querySelector:()=>null},hasSource:()=>false,startPreferredCamera:async()=>{opens++;}});
vm.runInContext(gestureCode,c);
const event=(distance)=>({touches:[{clientX:0,clientY:0},{clientX:distance,clientY:0}],target:{closest:()=>false},preventDefault(){this.prevented=true;}});
let e=event(100);handlers.get('touchstart')(e);assert.equal(e.prevented,true);
e=event(150);handlers.get('touchmove')(e);assert.equal(e.prevented,true);assert.deepEqual(values,[3]);
handlers.get('touchend')();handlers.get('touchmove')(event(200));assert.deepEqual(values,[3]);
vm.runInContext('referenceAligning=true',c);handlers.get('touchstart')(event(100));handlers.get('touchmove')(event(200));assert.deepEqual(values,[3]);
(async()=>{
 await vm.runInContext('resumeAuthorizedCamera()',c);assert.equal(queries,0);
 vm.runInContext('prefs.autoCamera=true',c);await vm.runInContext('resumeAuthorizedCamera()',c);assert.equal(queries,1);assert.equal(opens,0);
 permission='granted';await vm.runInContext('resumeAuthorizedCamera()',c);assert.equal(opens,1);
 c.document.visibilityState='hidden';await vm.runInContext('resumeAuthorizedCamera()',c);assert.equal(opens,1);
 console.log('PASS: grid geometry and capture hiding, pinch/native zoom isolation, opt-in and pre-authorized camera resume');
})().catch(err=>{console.error(err);process.exitCode=1;});
