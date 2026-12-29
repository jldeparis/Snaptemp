/* Validate the outline mask, geometry, capture isolation and local UI lifecycle. */
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const R=require('../reference.js'),html=fs.readFileSync(require('node:path').join(__dirname,'../index.html'),'utf8');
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
const nodes=new Map(),storage=new Map();let revoked=0,drew=null;
const $=id=>{if(!nodes.has(id))nodes.set(id,{style:{},classList:{toggle(){}},setAttribute(){},addEventListener(){},getContext(){return {createImageData:(w,h)=>({data:new Uint8ClampedArray(w*h*4)}),putImageData(p){drew=p;}}}});return nodes.get(id);};
Object.assign($('cameraView'),{clientWidth:400,clientHeight:800});
const ctx=vm.createContext({$,SnapReference:R,video:{videoWidth:400,videoHeight:300,addEventListener(){}},demoCanvas:{width:640,height:480},demo:false,hasSource:()=>true,localStorage:{getItem:k=>storage.get(k),setItem:(k,v)=>storage.set(k,v)},window:{addEventListener(){}},URL:{createObjectURL:()=>'blob:ref',revokeObjectURL:()=>revoked++},Image:class{naturalWidth=w;naturalHeight=h;async decode(){}},document:{createElement:()=>({getContext:()=>({drawImage(){},getImageData:()=>({data:rgba})})})}});
vm.runInContext(block,ctx);
(async()=>{
  assert.equal($('referenceOpacity').value,50);
  await vm.runInContext('loadReferenceFile({})',ctx);
  assert.equal(revoked,1);assert.equal($('referenceOptions').hidden,false);assert.equal($('referenceCanvas').hidden,false);assert.ok(drew.data.some((v,i)=>i%4===3&&v===255));
  assert.deepEqual($('referenceCanvas').style,{left:'0px',top:'250px',width:'400px',height:'300px',opacity:'0.5'});
  $('referenceOpacity').oninput({target:{value:'75'}});assert.equal($('referenceCanvas').style.opacity,'0.75');
  $('referenceOpacity').onchange({target:{value:'75'}});assert.equal(JSON.parse(storage.get('snaptempo-reference-prefs')).opacity,75);
  $('referenceToggle').onclick();assert.equal($('referenceCanvas').hidden,true);$('referenceToggle').onclick();assert.equal($('referenceCanvas').hidden,false);
  Object.assign($('cameraView'),{clientWidth:800,clientHeight:400});vm.runInContext('updateReferenceOverlay()',ctx);assert.equal($('referenceCanvas').style.top,'0px');
  vm.runInContext('hasSource=()=>false;updateReferenceOverlay()',ctx);assert.equal($('referenceCanvas').hidden,true);
  $('removeReference').onclick();assert.equal($('referenceOptions').hidden,true);assert.equal($('referenceCanvas').width,1);
  const draw=html.match(/function draw\(canvas\)\{[^\n]+/)[0];assert.match(draw,/ctx\.drawImage\(demo\?demoCanvas:video,0,0,canvas.width,canvas.height\)/);assert.ok(!/reference/i.test(draw));
  console.log('PASS: strong contours, transparent background, threshold, color, aspect fit, local import, opacity persistence, visibility, removal and capture isolation');
})().catch(e=>{console.error(e);process.exitCode=1;});
