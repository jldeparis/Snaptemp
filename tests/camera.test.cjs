/* Exercise device enumeration, selection, restoration, and native zoom using simulated media tracks. */
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const C=require('../camera.js'),html=fs.readFileSync(require('node:path').join(__dirname,'../index.html'),'utf8');
const entries=[{kind:'videoinput',deviceId:'main',label:'Back camera'},{kind:'videoinput',deviceId:'wide',label:'Wide rear'},{kind:'videoinput',deviceId:'front',label:'Front camera'},{kind:'videoinput',deviceId:'wide'},{kind:'audioinput',deviceId:'mic'},{kind:'videoinput',deviceId:'',label:'hidden'}];
assert.deepEqual(C.devices(entries).map(d=>d.id),['main','wide','front']);
assert.deepEqual(C.devices([{kind:'videoinput',deviceId:'x',label:''}]),[{id:'x',label:'Caméra 1'}]);
assert.deepEqual(C.constraints('environment','wide').video.deviceId,{exact:'wide'});
assert.ok(!C.constraints('environment','wide').video.facingMode);
assert.equal(C.constraints('user','').video.facingMode.ideal,'user');
assert.equal(C.facing({},'Front camera','environment'),'user');
assert.equal(C.zoomRange({getCapabilities:()=>({zoom:{min:1,max:4}}),getSettings:()=>({})}),null);
let calls=[],tracks=[],store=new Map(),nodes=new Map(),deniedIds=new Set(),pending=null;
const $=id=>{if(!nodes.has(id))nodes.set(id,{classList:{toggle(){},remove(){},add(){}},setAttribute(){},children:[],replaceChildren(){this.children=[];},append(x){this.children.push(x);},prepend(x){this.children.unshift(x);},showModal(){this.open=true;},close(){this.open=false;}});return nodes.get(id);};
function makeStream(id){
  const front=id==='front';let zoom=1;
  const track={label:front?'Front camera':'Rear camera',stopped:false,getSettings:()=>({deviceId:id,facingMode:front?'user':'environment',zoom}),getCapabilities:()=>id==='front'?{}:{zoom:{min:1,max:5,step:.1}},addEventListener(){},stop(){this.stopped=true;},async applyConstraints(c){assert.ok(!this.stopped);zoom=c.advanced[0].zoom;}};
  tracks.push(track);return {getVideoTracks:()=>[track],getTracks:()=>[track]};
}
const media={async enumerateDevices(){return entries;},async getUserMedia(c){
  calls.push(c);const id=c.video.deviceId?.exact||(c.video.facingMode.ideal==='user'?'front':'main');
  if(deniedIds.has(id)){const e=new Error('Missing');e.name='NotFoundError';throw e;}return makeStream(id);
}};
const context=vm.createContext({$,SnapCamera:C,navigator:{mediaDevices:media},window:{isSecureContext:true},document:{createElement:()=>({})},localStorage:{getItem:k=>store.get(k),setItem:(k,v)=>store.set(k,v)},video:{videoWidth:1920,play:async()=>{},classList:{toggle(){},add(){},remove(){}}},demoCanvas:{},cancelAnimationFrame(){},updateReferenceOverlay(){},status(){},savePrefs(){},token:0,raf:0,demo:false,lastCameraError:null,stream:null,facing:'environment',busy:false,starting:false,prefs:{mode:'photo',mirror:true},refresh(){vm.runInContext('refreshCameraControls()',context);}});
vm.runInContext(html.slice(html.indexOf('// Device IDs are stored locally'),html.indexOf('function flash(){')),context);
(async()=>{
 await vm.runInContext('openCameraPicker()',context);assert.equal($('cameraPicker').open,true);assert.match($('cameraPickerStatus').textContent,/Avant ou Arrière/);$('cameraPicker').close();
 assert.equal(await vm.runInContext('startPreferredCamera()',context),true);assert.equal(calls[0].video.facingMode.ideal,'environment');
 assert.equal($('cameraDevice').children.length,3);assert.equal($('cameraDevice').value,'main');assert.equal($('cameraZoomRow').hidden,false);
 assert.equal(await vm.runInContext("chooseCamera('environment','wide')",context),true);assert.equal(tracks[0].stopped,true);assert.equal(calls.at(-1).video.deviceId.exact,'wide');
 assert.equal(JSON.parse(store.get('snaptempo-camera-prefs')).environment,'wide');
 await vm.runInContext('applyCameraZoom(3.2)',context);assert.equal($('cameraZoomValue').textContent,'3.2×');
 await vm.runInContext("chooseCamera('user','front')",context);assert.equal($('cameraZoomRow').hidden,true);assert.equal(context.prefs.mode,'selfie');
 await vm.runInContext("chooseCamera('environment',preferredCamera('environment'),true)",context);assert.equal(calls.at(-1).video.deviceId.exact,'wide');
 deniedIds.add('front');assert.equal(await vm.runInContext("chooseCamera('user','front')",context),false);assert.equal($('cameraDevice').value,'wide');assert.match($('cameraPickerStatus').textContent,/rétablie/);
 deniedIds.add('wide');assert.equal(await vm.runInContext("openCamera('environment','wide',true)",context),true);assert.equal(calls.at(-1).video.facingMode.ideal,'environment');assert.equal($('cameraDevice').value,'main');
 await vm.runInContext('openCameraPicker()',context);assert.equal($('cameraPicker').open,true);
 vm.runInContext('busy=true;refreshCameraControls()',context);assert.equal($('cameraDevice').disabled,true);assert.equal($('cameraZoom').disabled,true);
 console.log('PASS: camera listing, exact device selection, local memory, native zoom, fallback, restoration, capture lock');
})().catch(e=>{console.error(e);process.exitCode=1;});
