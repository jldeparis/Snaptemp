/* Validate the seeded segmentation, mask-aware processing and original-preserving PNG export. */
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),subject=require('../subject.js'),fx=require('../effects.js');
const w=120,h=90,input=new Uint8ClampedArray(w*h*4);
for(let y=0;y<h;y++)for(let x=0;x<w;x++){
  const i=(y*w+x)*4,inSubject=x>=36&&x<84&&y>=20&&y<75;
  input.set(inSubject?[215+(x%12),55+(y%9),45,255]:[35+(x%9),70,190+(y%11),255],i);
}
const saved=input.slice(),cfg=subject.normalize({style:'solid',color:'#112233',seeds:[{x:.5,y:.48,kind:'fg'},{x:.10,y:.10,kind:'bg'},{x:.89,y:.86,kind:'bg'}]});
const mask=subject.segment(input,w,h,cfg);assert.deepEqual(input,saved);assert.equal(mask.data.length,w*h);assert.ok(mask.data[45*w+60]>250);assert.ok(mask.data[8*w+8]<5);
let tp=0,fp=0,fn=0;for(let y=0;y<h;y++)for(let x=0;x<w;x++){const truth=x>=36&&x<84&&y>=20&&y<75,pred=mask.data[y*w+x]>=128;if(truth&&pred)tp++;else if(pred)fp++;else if(truth)fn++;}
const iou=tp/(tp+fp+fn);assert.ok(iou>.85,'Synthetic foreground IoU '+iou);
const border=subject.segment(input,w,h,{seeds:[{x:.5,y:.5,kind:'fg'}]});assert.ok(border.data[45*w+60]>250);assert.ok(border.data[0]<5);
assert.equal(subject.segment(input,w,h,{seeds:[{x:.1,y:.1,kind:'bg'}]}),null);
const corrected=subject.segment(input,w,h,{...cfg,seeds:[...cfg.seeds,{x:.5,y:.48,kind:'bg'},{x:.40,y:.40,kind:'fg'}]});assert.equal(corrected.data[43*w+60],0);
const foreground=(45*w+60)*4,background=(8*w+8)*4;
for(const style of Object.keys(subject.styles)){
  const c={...cfg,style},out=subject.apply(input.slice(),w,h,mask,c);
  assert.deepEqual(out.subarray(foreground,foreground+4),input.subarray(foreground,foreground+4),style);
  if(style==='transparent'){assert.equal(out[background+3],0);assert.deepEqual(out.subarray(background,background+3),input.subarray(background,background+3));}
  else {assert.equal(out[background+3],255);if(style==='none'||style==='image')assert.deepEqual(out,input);else if(style!=='blur')assert.notDeepEqual(out.subarray(background,background+3),input.subarray(background,background+3),style);}
}
const solid=subject.apply(input.slice(),w,h,mask,cfg);assert.deepEqual([...solid.subarray(background,background+4)],[17,34,51,255]);
assert.deepEqual(subject.apply(input.slice(),w,h,mask,{...cfg,strength:0}),input);
assert.deepEqual(input,saved);
// Check the real editor uses PNG for transparent selections and keeps the original JPEG.
const html=fs.readFileSync(require('node:path').join(__dirname,'../index.html'),'utf8'),code=html.slice(html.indexOf('async function renderEdited(){'),html.indexOf('for(const [id,title] of Object.entries(SnapEffects.textures))'));
const original=new Blob(['original-bytes'],{type:'image/jpeg'}),item={name:'SnapTempo-photo-test.jpg',originalBlob:original,blob:original,url:'blob:original',config:fx.normalize(),subject:subject.normalize()},elements=new Map();let pixels,changes=0;
const $=id=>{if(!elements.has(id))elements.set(id,{open:true});return elements.get(id);};
const canvas={getContext:()=>({drawImage(){},getImageData(){return{data:input.slice()};},putImageData(image){pixels=image.data.slice();}}),toBlob:(fn,type)=>fn(new Blob([pixels],{type}))};
const ctx=vm.createContext({SnapEffects:fx,SnapSubject:subject,editConfig:fx.normalize(),editSubject:subject.normalize({...cfg,style:'transparent'}),editBackground:null,editSource:{width:w,height:h},current:item,editRevision:0,resetComparison(){},guideMode:false,URL:{createObjectURL:()=>('blob:'+ ++changes),revokeObjectURL(){}},$,document:{createElement:()=>canvas},getSubjectMask:()=>mask,editMessage(){},exportReady(){},wait:()=>Promise.resolve(),renderGallery(){},shareAvailability(){},setSelection(){},updateSubjectPanel(){}});
vm.runInContext(code,ctx);
(async()=>{await vm.runInContext('renderEdited()',ctx);assert.equal(item.blob.type,'image/png');assert.match(item.name,/\.png$/);assert.equal(pixels[background+3],0);assert.equal(item.originalBlob,original);
ctx.editSubject=subject.normalize();await vm.runInContext('renderEdited()',ctx);assert.equal(item.blob,original);assert.match(item.name,/\.jpg$/);assert.deepEqual(input,saved);
console.log('PASS: seeded segmentation, synthetic IoU '+iou.toFixed(3)+', 6 background styles, foreground preservation, transparent export and restoration');})().catch(err=>{console.error(err);process.exitCode=1;});
