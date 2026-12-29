/* Exercise the actual post-capture GIF renderer and non-destructive state transitions. */
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const html=fs.readFileSync(require('node:path').join(__dirname,'../index.html'),'utf8');
const script=html.split('<script>/*')[1].split('</script>')[0];
const gif='/*'+script.split("\n'use strict';\nconst $=")[0];
const render=script.slice(script.indexOf('async function renderEdited(){'),script.indexOf('for(const [id,title] of Object.entries(SnapEffects.textures))'));
const fx=require('../effects.js');const base=new Uint8ClampedArray([10,20,30,255,90,100,110,255,180,190,200,255,210,220,230,255]);
const original=new Blob(['original-bytes'],{type:'image/gif'}),item={raw:{width:2,height:2,frames:[base,base.slice()],delays:[25,25]},originalBlob:original,blob:original,url:'blob:original',config:fx.normalize()};
let counter=0;const ctx=vm.createContext({Blob,Uint8ClampedArray,SnapEffects:fx,URL:{createObjectURL:()=>`blob:${++counter}`,revokeObjectURL:()=>{}},current:item,editSource:{},editConfig:fx.normalize({look:'negative',amount:100}),editRevision:0,editMessage:()=>{},exportReady:()=>{},renderGallery:()=>{},shareAvailability:()=>{},setSelection:()=>{},wait:()=>Promise.resolve(),$:()=>({open:true})});
vm.runInContext(gif+'\n'+render,ctx);
(async()=>{await vm.runInContext('renderEdited()',ctx);assert.equal(item.blob.type,'image/gif');const bytes=Buffer.from(await item.blob.arrayBuffer());assert.equal(bytes.subarray(0,6).toString(),'GIF89a');assert.equal(item.config.look,'negative');assert.deepEqual(item.raw.frames[0],new Uint8ClampedArray([10,20,30,255,90,100,110,255,180,190,200,255,210,220,230,255]));assert.equal(item.originalBlob,original);ctx.editConfig=fx.normalize({look:'none'});await vm.runInContext('renderEdited()',ctx);assert.equal(item.blob,original);assert.equal(item.config.look,'none');console.log('PASS: post-capture GIF edit, original frame preservation, original restore');})().catch(e=>{console.error(e);process.exitCode=1;});
