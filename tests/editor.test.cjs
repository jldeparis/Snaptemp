/* Exercise the actual post-capture GIF renderer and non-destructive state transitions. */
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const html=fs.readFileSync(require('node:path').join(__dirname,'../index.html'),'utf8');
const script=html.split('<script>/*')[1].split('</script>')[0];
const gif='/*'+script.split("\n'use strict';\nconst $=")[0];
const render=script.slice(script.indexOf('async function renderEdited(){'),script.indexOf('for(const [id,title] of Object.entries(SnapEffects.textures))'));
const fx=require('../effects.js');const base=new Uint8ClampedArray([10,20,30,255,90,100,110,255,180,190,200,255,210,220,230,255]);
const original=new Blob(['original-bytes'],{type:'image/gif'}),item={raw:{width:2,height:2,frames:[base,base.slice()],delays:[25,25]},originalBlob:original,blob:original,url:'blob:original',config:fx.normalize()};
function gifDelays(bytes){
  let i=13+(bytes[10]&128?3*(1<<((bytes[10]&7)+1)):0),delay=0;const delays=[];
  const skip=()=>{let n;while((n=bytes[i++])!==0){assert.ok(i+n<=bytes.length);i+=n;}};
  while(i<bytes.length){const tag=bytes[i++];if(tag===59)break;
    if(tag===33){const label=bytes[i++];if(label===249){assert.equal(bytes[i++],4);i++;delay=bytes[i]+256*bytes[i+1];i+=3;assert.equal(bytes[i++],0);}else skip();}
    else if(tag===44){const packed=bytes[i+8];i+=9;if(packed&128)i+=3*(1<<((packed&7)+1));i++;skip();delays.push(delay);}
    else throw new Error('Invalid GIF block '+tag);
  }return delays;
}
let counter=0;const ctx=vm.createContext({Blob,Uint8ClampedArray,SnapEffects:fx,SnapSubject:require('../subject.js'),editSubject:require('../subject.js').normalize(),editBackground:null,guideMode:false,URL:{createObjectURL:()=>`blob:${++counter}`,revokeObjectURL:()=>{}},current:item,editSource:{},editConfig:fx.normalize({look:'negative',amount:100}),editRevision:0,resetComparison(){},editMessage:()=>{},exportReady:()=>{},renderGallery:()=>{},shareAvailability:()=>{},setSelection:()=>{},wait:()=>Promise.resolve(),$:()=>({open:true})});
vm.runInContext(gif+'\n'+render,ctx);
(async()=>{await vm.runInContext('renderEdited()',ctx);assert.equal(item.blob.type,'image/gif');const bytes=Buffer.from(await item.blob.arrayBuffer());assert.equal(bytes.subarray(0,6).toString(),'GIF89a');assert.equal(item.config.look,'negative');assert.deepEqual(item.raw.frames[0],new Uint8ClampedArray([10,20,30,255,90,100,110,255,180,190,200,255,210,220,230,255]));assert.equal(item.originalBlob,original);ctx.editConfig=fx.normalize({look:'none'});await vm.runInContext('renderEdited()',ctx);assert.equal(item.blob,original);assert.equal(item.config.look,'none');const sourceFrames=Array.from({length:4},(_,n)=>Uint8ClampedArray.from(base,(v,i)=>i%4===3?v:(v+n*25)%256));const snapshot=sourceFrames.map(p=>p.slice());
item.raw={width:2,height:2,frames:sourceFrames,delays:[12,13,12,13]};
ctx.editConfig=fx.normalize({look:'comic',secondLook:'cyanotype',motion:'boomerang',texture:'grain'});
await vm.runInContext('renderEdited()',ctx);
assert.deepEqual(gifDelays(new Uint8Array(await item.blob.arrayBuffer())),[12,13,12,13,12,13]);
assert.deepEqual(item.raw.frames,snapshot);assert.equal(item.config.secondLook,'cyanotype');assert.equal(item.config.motion,'boomerang');
ctx.editConfig=fx.normalize();await vm.runInContext('renderEdited()',ctx);assert.equal(item.blob,original);
console.log('PASS: post-capture GIF edit, combined effect export, actual boomerang GIF timing, original frame preservation and restoration');})().catch(e=>{console.error(e);process.exitCode=1;});
