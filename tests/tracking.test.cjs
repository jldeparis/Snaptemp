/* Validate the automatic foreground proposal, frame-to-frame tracking and composed GIF export. */
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),subject=require('../subject.js'),fx=require('../effects.js');
const w=120,h=90,count=5;
function makeFrame(n){const data=new Uint8ClampedArray(w*h*4);for(let y=0;y<h;y++)for(let x=0;x<w;x++){
  const i=(y*w+x)*4,sx=x-n*5,inside=sx>=30&&sx<75&&y>=22&&y<70;
  data.set(inside?[185+(sx*7+y*3)%65,42+(sx*3+y*5)%35,35+(sx*11+y)%25,255]:[22+x%9,60+y%8,190+x%11,255],i);
}return data;}
const frames=Array.from({length:count},(_,n)=>makeFrame(n)),raw={width:w,height:h,frames,delays:[12,13,12,13,12]},saved=frames.map(p=>p.slice());
const seeds=subject.autoSeeds(frames[0],w,h);assert.ok(seeds.some(p=>p.kind==='fg'));assert.ok(seeds.some(p=>p.kind==='bg'));
for(const seed of seeds.filter(p=>p.kind==='fg'))assert.ok(seed.x*(w-1)>=29&&seed.x*(w-1)<=75&&seed.y*(h-1)>=21&&seed.y*(h-1)<=70,'automatic seed is on synthetic subject');
const cfg=subject.normalize({style:'image',seeds}),masks=[];
let activeSeeds=seeds;
for(let n=0;n<count;n++){
  let mask;if(n===0)mask=subject.segment(frames[n],w,h,{...cfg,seeds:activeSeeds});else{const step=subject.trackStep(frames[n-1],frames[n],w,h,{...cfg,seeds:activeSeeds});activeSeeds=step.seeds;mask=step.mask;}
  assert.ok(mask);masks.push(mask);
  let tp=0,fp=0,fn=0;for(let y=0;y<h;y++)for(let x=0;x<w;x++){const truth=x>=30+n*5&&x<75+n*5&&y>=22&&y<70,pred=mask.data[y*w+x]>=128;if(truth&&pred)tp++;else if(pred)fp++;else if(truth)fn++;}
  const iou=tp/(tp+fp+fn);assert.ok(iou>.80,'Synthetic frame '+n+' IoU '+iou);console.log('Tracking synthetic frame '+n+' IoU '+iou.toFixed(3));
}
assert.deepEqual(frames,saved);
const bg={width:3,height:2,data:new Uint8ClampedArray([10,190,20,255,10,190,20,255,10,190,20,255,10,190,20,255,10,190,20,255,10,190,20,255])};
const edited=subject.apply(frames[0].slice(),w,h,masks[0],cfg,bg);
assert.deepEqual([...edited.subarray(0,4)],[10,190,20,255]);
const center=(45*w+52)*4;assert.deepEqual(edited.subarray(center,center+4),frames[0].subarray(center,center+4));
assert.deepEqual(subject.apply(frames[0].slice(),w,h,masks[0],cfg),frames[0]);
const sized=subject.resize(frames[0],w,h,60);assert.deepEqual([sized.width,sized.height],[60,45]);assert.equal(sized.data.length,60*45*4);
// Use the actual GIF encoder, tracker, bounded frame cache and editor export.
const html=fs.readFileSync(require('node:path').join(__dirname,'../index.html'),'utf8'),script=html.split('<script>/*')[1].split('</script>')[0],gif='/*'+script.split("\n'use strict';\nconst $=")[0];
const code=html.slice(html.indexOf('async function getTrackingMasks('),html.indexOf('for(const [id,title] of Object.entries(SnapEffects.textures))'));
const original=new Blob(['original-bytes'],{type:'image/gif'}),item={name:'SnapTempo-gif-test.gif',originalBlob:original,blob:original,url:'blob:original',raw,config:fx.normalize(),subject:subject.normalize()},els=new Map();let urls=0,progress=[],revoked=[];
const $=id=>{if(!els.has(id))els.set(id,{open:true});return els.get(id);};
const ctx=vm.createContext({SnapEffects:fx,SnapSubject:subject,editConfig:fx.normalize({motion:'boomerang'}),editSubject:cfg,editBackground:bg,editSource:{width:w,height:h},current:item,editRevision:0,resetComparison(){},guideMode:false,trackCache:null,backgroundLoadId:0,URL:{createObjectURL:()=>('blob:'+ ++urls),revokeObjectURL:url=>revoked.push(url)},$,Image:class{constructor(){this.naturalWidth=2000;this.naturalHeight=1000;}decode(){return Promise.resolve();}},document:{createElement:()=>({getContext:()=>({drawImage(){},getImageData:(x,y,w,h)=>({data:new Uint8ClampedArray(w*h*4)})})})},Blob,Uint8ClampedArray,editMessage:m=>progress.push(m),exportReady(){},wait:()=>Promise.resolve(),renderGallery(){},shareAvailability(){},setSelection(){},updateSubjectPanel(){}});
vm.runInContext(gif+'\n'+code,ctx);
function gifFrameCount(bytes){
  let i=13+(bytes[10]&128?3*(1<<((bytes[10]&7)+1)):0),count=0;
  const skip=()=>{let n;while((n=bytes[i++])!==0){assert.ok(i+n<=bytes.length);i+=n;}};
  while(i<bytes.length){const tag=bytes[i++];if(tag===59)break;if(tag===33){i++;skip();}else if(tag===44){const packed=bytes[i+8];i+=9;if(packed&128)i+=3*(1<<((packed&7)+1));i++;skip();count++;}else throw Error('Invalid GIF block '+tag);}return count;
}
(async()=>{
  await vm.runInContext('renderEdited()',ctx);
  assert.equal(item.blob.type,'image/gif');assert.equal(gifFrameCount(new Uint8Array(await item.blob.arrayBuffer())),8);
  assert.equal(item.subject.style,'image');assert.equal(item.background,bg);assert.ok(progress.some(m=>m==='Suivi du sujet : 5/5'));
  assert.equal(ctx.trackCache.masks.length,count);const cache=ctx.trackCache;
  const reader=vm.runInContext('makeSubjectFrameReader(current.raw,trackCache.masks,editSubject,editBackground)',ctx);
  assert.deepEqual([...reader(0).subarray(0,4)],[10,190,20,255]);assert.equal(reader(0),reader(0));
  progress=[];ctx.editSubject=subject.normalize({...cfg,style:'mono'});await vm.runInContext('renderEdited()',ctx);assert.equal(ctx.trackCache,cache);assert.ok(!progress.some(m=>m.startsWith('Suivi')));
  ctx.editConfig=fx.normalize();ctx.editSubject=subject.normalize();ctx.editBackground=null;await vm.runInContext('renderEdited()',ctx);assert.equal(item.blob,original);assert.deepEqual(frames,saved);
  ctx.guideMode=true;await vm.runInContext('loadSubjectBackground({})',ctx);assert.deepEqual([ctx.editBackground.width,ctx.editBackground.height],[1600,800]);assert.ok(revoked.includes('blob:'+urls));
  console.log('PASS: automatic seeds, moving synthetic subject, local image loading/compositing, cached tracking, boomerang GIF encoding and original restoration');
})().catch(err=>{console.error(err);process.exitCode=1;});
