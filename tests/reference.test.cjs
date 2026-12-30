/* Validate the outline mask, geometry, capture isolation and local UI lifecycle. */
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const R=require('../reference.js'),S=require('../subject.js'),html=fs.readFileSync(require('node:path').join(__dirname,'../index.html'),'utf8');
const w=64,h=48,rgba=new Uint8ClampedArray(w*h*4);
for(let y=0;y<h;y++)for(let x=0;x<w;x++){
  const i=(y*w+x)*4,v=x>=16&&x<48&&y>=12&&y<36?255:0;
  rgba.set([v,v,v,255],i);
}
const before=rgba.slice(),edges=R.detect(rgba,w,h),result=R.render(edges,w,h);
assert.deepEqual(rgba,before);
assert.ok(result.count>80&&result.count<180,result.count);
for(const [x,y] of [[0,0],[32,24],[4,4],[56,40]])assert.equal(result.data[(y*w+x)*4+3],0);
for(let i=0;i<edges.length;i++)if(result.data[i*4+3])assert.ok(edges[i]>=64);
assert.equal(R.render(R.detect(new Uint8ClampedArray(w*h*4).fill(255),w,h),w,h).count,0);
const weak=rgba.map((v,i)=>i%4===3?255:Math.round(v*.25)),weakEdges=R.detect(weak,w,h);
assert.ok(R.render(weakEdges,w,h,0).count>0);assert.equal(R.render(weakEdges,w,h,35).count,0);
const cyan=R.render(edges,w,h,35,'#00e5ff');const idx=cyan.data.findIndex((v,i)=>i%4===3&&v===255);assert.deepEqual([...cyan.data.slice(idx-3,idx+1)],[0,229,255,255]);
assert.deepEqual(R.fitRect(400,800,400,300),{x:0,y:250,width:400,height:300});
assert.deepEqual(R.fitRect(800,400,300,400),{x:250,y:0,width:300,height:400});
const block=html.slice(html.indexOf('// Reference images stay in memory'),html.lastIndexOf('refresh();renderGallery();'));
const legacy=vm.createContext({localStorage:{getItem:()=>JSON.stringify({mode:'photo',opacity:60})}});
vm.runInContext(block.slice(0,block.indexOf('let referencePreviewMode='))+'globalThis.migrated={...refPrefs};',legacy);
assert.equal(legacy.migrated.mode,'edges');assert.equal(legacy.migrated.opacity,60);
assert.ok(!html.includes('<option value="photo">Photo entière</option>'));
const nodes=new Map(),storage=new Map();let revoked=0,drew=null,lastWorker,timerId=0;const timers=new Map(),painted=new Map();
class Worker{constructor(url){assert.match(url,/reference-ai\.js/);lastWorker=this;}postMessage(data){assert.equal(data.rgba.byteLength,320*320*4);}terminate(){this.terminated=true;}}
const mask=new Uint8Array(320*320);
for(let y=70;y<230;y++)for(let x=45;x<185;x++)if(!(x>80&&x<110&&y>110&&y<150))mask[y*320+x]=255;
mask[12*320+20]=255;
const sil=R.silhouette(mask,320,320,320,320,35,0);
assert.ok(sil.count>500);
assert.equal(sil.data[(12*320+20)*4+3],0);
assert.equal(sil.data[(120*320+81)*4+3],0);
assert.equal(sil.data[(70*320+100)*4+3],255);
assert.equal(R.silhouette(new Uint8Array(320*320),320,320,320,320).count,0);
const p0={x:0,y:0,scale:1,angle:0},f={x:0,y:0,width:400,height:300};
assert.deepEqual(R.gesture(p0,f,[{x:100,y:100}],[{x:140,y:130}]),{x:.1,y:.1,scale:1,angle:0});
const zoom=R.gesture(p0,f,[{x:150,y:150},{x:250,y:150}],[{x:200,y:50},{x:200,y:250}]);
assert.equal(zoom.scale,2);assert.equal(zoom.angle,90);assert.equal(zoom.x,0);assert.equal(zoom.y,0);

const $=id=>{if(!nodes.has(id))nodes.set(id,{style:{},classList:{toggle(){}},setAttribute(){},addEventListener(){},showModal(){this.open=true;},close(){this.open=false;},click(){this.clicked=true;},getContext(){return {drawImage(){},createImageData:(w,h)=>({data:new Uint8ClampedArray(w*h*4)}),putImageData(p){drew=p;painted.set(id,p.data.slice());}}}});return nodes.get(id);};
Object.assign($('cameraView'),{clientWidth:400,clientHeight:800});
const ctx=vm.createContext({$,SnapReference:R,SnapSubject:S,Worker,ArrayBuffer,Uint8Array,busy:false,starting:false,stream:null,prefs:{mode:'photo'},setTimeout:(fn,delay)=>{timers.set(++timerId,{fn,delay});return timerId;},clearTimeout:id=>timers.delete(id),video:{videoWidth:400,videoHeight:300,addEventListener(){}},demoCanvas:{width:640,height:480},demo:false,hasSource:()=>true,localStorage:{getItem:k=>storage.get(k),setItem:(k,v)=>storage.set(k,v)},window:{addEventListener(){}},URL:{createObjectURL:()=>'blob:ref',revokeObjectURL:()=>revoked++},Image:class{naturalWidth=w;naturalHeight=h;async decode(){}},document:{visibilityState:'visible',querySelector:()=>$('referenceEditor').open?{}:null,createElement:()=>({getContext:()=>({drawImage(){},getImageData:(x,y,w,h)=>({data:w===320?new Uint8ClampedArray(320*320*4):rgba})})})}});
vm.runInContext(block,ctx);
(async()=>{
  assert.equal($('referenceOpacity').value,50);
  vm.runInContext('syncReferencePreview()',ctx);
  assert.equal($('referenceEmpty').hidden,false);assert.equal($('referenceFooter').hidden,true);
  $('openReference').onclick();assert.equal($('referenceEditor').open,true);
  $('loadReference').onclick();assert.equal($('referenceFile').clicked,true);
  $('referenceBack').onclick();assert.equal($('referenceEditor').open,false);
  $('settings').open=true;$('openReferenceSettings').onclick();assert.equal($('settings').open,false);assert.equal($('referenceEditor').open,true);

  await vm.runInContext('loadReferenceFile({})',ctx);
  assert.equal(revoked,1);assert.equal($('referenceOptions').hidden,false);assert.equal($('referenceCanvas').hidden,false);assert.ok(drew.data.some((v,i)=>i%4===3&&v===255));
  assert.deepEqual($('referenceCanvas').style,{left:'0px',top:'250px',width:'400px',height:'300px',opacity:'0.5',transform:'rotate(0deg)'});
  assert.equal($('referenceMode').value,'ai');assert.ok(lastWorker);
  assert.equal($('referenceEmpty').hidden,true);assert.equal($('referenceFooter').hidden,false);
  $('useReferenceWithHelp').onclick();assert.equal($('referenceEditor').open,false);assert.equal($('alignmentActions').hidden,false);assert.equal($('alignmentAssist').textContent,'Aide activée');
  $('alignmentAssist').onclick();assert.equal($('alignmentAssist').textContent,'Aide au cadrage');
  $('openReference').onclick();$('useReference').onclick();assert.equal($('alignmentAssist').textContent,'Aide au cadrage');
  $('liveContours').onclick();assert.equal($('alignmentAssist').textContent,'Aide activée');$('liveContours').onclick();
  $('openReference').onclick();
  assert.equal($('referenceOriginal').hidden,false);assert.equal($('referencePreview').hidden,false);assert.deepEqual(painted.get('referencePreview'),painted.get('referenceCanvas'));
  $('referenceViewOriginal').onclick();assert.equal($('referencePreview').hidden,true);assert.equal($('referenceOriginal').style.opacity,'1');
  $('referenceViewLayer').onclick();assert.equal($('referenceOriginal').hidden,true);assert.equal($('referencePreview').hidden,false);
  $('referenceViewOverlay').onclick();assert.equal($('referenceOriginal').hidden,false);assert.equal($('referenceOriginal').style.opacity,'0.65');
  $('referenceThreshold').oninput({target:{value:'45'}});$('referenceThreshold').oninput({target:{value:'50'}});
  const scheduled=[...timers.entries()].filter(([,t])=>t.delay===80);assert.equal(scheduled.length,1);timers.delete(scheduled[0][0]);scheduled[0][1].fn();assert.deepEqual(painted.get('referencePreview'),painted.get('referenceCanvas'));

  lastWorker.onmessage({data:{mask:mask.buffer}});assert.equal(lastWorker.terminated,true);
  assert.equal($('referenceStatus').textContent,'Silhouette IA prête');
  $('referenceReset').onclick();assert.ok(parseFloat($('referenceCanvas').style.left)>0);
  vm.runInContext('resetReferencePose()',ctx);
  // Legacy whole-photo preferences must never paint the original in the finder.
  $('referenceMode').onchange({target:{value:'photo'}});assert.equal($('referenceMode').value,'edges');
  assert.equal(JSON.parse(storage.get('snaptempo-reference-prefs')).mode,'edges');
  assert.deepEqual(painted.get('referenceCanvas'),R.render(R.detect(rgba,w,h),w,h,50).data);
  assert.equal(painted.get('referenceCanvas')[3],0);
  assert.notDeepEqual(painted.get('referenceCanvas'),rgba);
  vm.runInContext("referenceMode='photo';renderReferenceContours()",ctx);
  assert.equal(painted.get('referenceCanvas')[3],0);
  assert.notDeepEqual(painted.get('referenceCanvas'),rgba);

  $('referenceMode').onchange({target:{value:'ai'}});assert.equal($('referenceStatus').textContent,'Silhouette IA prête');
  await vm.runInContext('loadReferenceFile({})',ctx);const failing=lastWorker;failing.onerror();assert.equal(failing.terminated,true);assert.equal($('referenceMode').value,'local');assert.match($('referenceStatus').textContent,/IA indisponible/);
  $('referenceMode').onchange({target:{value:'ai'}});const stale=lastWorker; $('referenceMode').onchange({target:{value:'local'}});assert.equal(stale.terminated,true);stale.onmessage({data:{mask:mask.buffer}});assert.equal($('referenceMode').value,'local');
  $('referenceAlign').onclick();assert.equal($('referenceAlign').textContent,'Terminer');vm.runInContext('busy=true;updateReferenceOverlay()',ctx);assert.equal($('referenceTools').hidden,true);vm.runInContext('busy=false;updateReferenceOverlay()',ctx);

  $('referenceOpacity').oninput({target:{value:'75'}});assert.equal($('referenceCanvas').style.opacity,'0.75');assert.equal($('referencePreview').style.opacity,'0.75');
  $('referenceOpacity').onchange({target:{value:'75'}});assert.equal(JSON.parse(storage.get('snaptempo-reference-prefs')).opacity,75);
  $('referenceToggle').onclick();assert.equal($('referenceCanvas').hidden,true);assert.equal($('referenceTools').hidden,false);assert.equal($('referenceAlign').hidden,true);$('useReference').onclick();assert.equal($('referenceEditor').open,false);assert.equal($('referenceCanvas').hidden,false);
  Object.assign($('cameraView'),{clientWidth:800,clientHeight:400});vm.runInContext('updateReferenceOverlay()',ctx);assert.equal($('referenceCanvas').style.top,'0px');
  vm.runInContext('hasSource=()=>false;updateReferenceOverlay()',ctx);assert.equal($('referenceCanvas').hidden,true);
  $('removeReference').onclick();assert.equal($('referenceOptions').hidden,true);assert.equal($('referenceCanvas').width,1);assert.equal($('referencePreview').width,1);assert.equal($('referenceEmpty').hidden,false);assert.equal($('referenceFooter').hidden,true);
  const draw=html.match(/function draw\(canvas\)\{[^\n]+/)[0];assert.match(draw,/ctx\.drawImage\(demo\?demoCanvas:video,0,0,canvas.width,canvas.height\)/);assert.ok(!/reference/i.test(draw));
  console.log('PASS: strong contours, AI lifecycle, independent editor, synchronized preview modes and opacity, live threshold, camera return, removal and capture isolation');
})().catch(e=>{console.error(e);process.exitCode=1;});
