/* Exercise the actual categorized gallery and animated thumbnail controller with a DOM/canvas test double. */
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),fx=require('../effects.js');
const html=fs.readFileSync(require('node:path').join(__dirname,'../index.html'),'utf8');
const code=html.slice(html.indexOf('function readEffectFavorites(value){'),html.indexOf('async function renderEdited(){'));
class Element{
  constructor(tag='div'){this.tag=tag;this.children=[];this.dataset={};this.attributes={};this.classList={toggle:(name,on)=>{this[name]=on;}};this.frames=[];this.value='';this.open=true;}
  append(...children){this.children.push(...children);}
  replaceChildren(...children){this.children=children;}
  setAttribute(name,value){this.attributes[name]=value;}
  getBoundingClientRect(){return {top:0,bottom:400,left:0,width:112,height:84};}
  getContext(){const self=this;return {canvas:this,clearRect(){},drawImage(){},beginPath(){},arc(){},fill(){},stroke(){},getImageData(){return{data:new Uint8ClampedArray(self.width*self.height*4).fill(100)};},putImageData(image){self.frames.push(image.data.slice());}};}
}
class ImageData{constructor(data,width,height){this.data=data;this.width=width;this.height=height;}}
const els=new Map(),$=id=>{if(!els.has(id))els.set(id,new Element());return els.get(id);};
const width=112,height=84,raw={width,height,frames:[new Uint8ClampedArray(width*height*4).fill(50),new Uint8ClampedArray(width*height*4).fill(190),new Uint8ClampedArray(width*height*4).fill(100)],delays:[25,25,25]};
let clock=0,callback=null,renders=0;
const ctx=vm.createContext({$,SnapEffects:fx,SnapSubject:require('../subject.js'),editSubject:require('../subject.js').normalize(),editBackground:null,backgroundLoadId:0,trackCache:null,subjectMask:null,subjectRaw:null,maskKey:'',guideMode:false,markKind:'fg',drawing:false,resetComparison(){},localStorage:{getItem:()=>null,setItem(){}},exportReady:ready=>{ctx.editReady=ready;},document:{createElement:tag=>new Element(tag),hidden:false},ImageData,Uint8ClampedArray,THUMB_W:width,THUMB_H:height,editSource:{width,height},thumbRaw:raw,thumbTimer:0,thumbTiles:[],current:{raw},editConfig:fx.normalize(),editReady:true,performance:{now:()=>clock},setInterval:fn=>{callback=fn;return 1;},clearInterval:()=>{callback=null;},renderEdited:()=>{renders++;}});
vm.runInContext(code+'\ninitCategories();renderEffectGallery();',ctx);
assert.equal($('effectCategory').children.length,8);
assert.equal($('effectGallery').children.length,fx.groups.colors.ids.length);
assert.equal($('effectGallery').children[0].attributes['aria-pressed'],'true');
const originalTile=$('effectGallery').children[0].children[0],first=originalTile.frames[0];clock=260;callback();
assert.equal(originalTile.frames.length,2);assert.notDeepEqual(originalTile.frames[1],first);
$('effectCategory').value='motion';vm.runInContext('renderEffectGallery()',ctx);
assert.equal($('effectGallery').children.length,11);
const boomerang=$('effectGallery').children.find(e=>e.dataset.motion==='boomerang');
boomerang.onclick();assert.equal(ctx.editConfig.motion,'boomerang');assert.equal(renders,1);
assert.equal($('effectGallery').children.find(e=>e.dataset.motion==='boomerang').attributes['aria-pressed'],'true');
$('effectCategory').value='art';vm.runInContext('renderEffectGallery()',ctx);
$('effectGallery').children.find(e=>e.dataset.look==='pencil').onclick();
assert.equal(ctx.editConfig.look,'pencil');assert.equal(ctx.editConfig.motion,'boomerang');
$('effectGallery').children[0].onclick();assert.equal(ctx.editConfig.motion,'none');assert.equal(ctx.editConfig.look,'none');
vm.runInContext('stopThumbs();current={};thumbRaw=null;initCategories();renderEffectGallery()',ctx);
assert.equal(callback,null);assert.equal($('effectCategory').children.length,6);assert.ok($('effectCategory').children.some(e=>e.value==='subject'));assert.equal($('motionAdjust').hidden,true);
assert.equal($('effectGallery').children.length,fx.groups.colors.ids.length);
$('effectCategory').value='subject';vm.runInContext('renderEffectGallery()',ctx);
assert.equal($('subjectPanel').hidden,false);assert.equal($('subjectGuide').hidden,false);assert.equal($('previewImage').hidden,true);assert.equal(ctx.editReady,false);
vm.runInContext('drawing=true;addGuideMark({clientX:56,clientY:42});guideFinish()',ctx);
assert.equal(ctx.editSubject.seeds.length,1);assert.ok(ctx.subjectMask);
vm.runInContext("markKind='bg';drawing=true;addGuideMark({clientX:8,clientY:8});guideFinish()",ctx);
assert.equal(ctx.editSubject.seeds.length,2);
assert.equal(ctx.subjectMask.data[8*112+8],0);
$('effectCategory').value='colors';vm.runInContext('renderEffectGallery()',ctx);
assert.equal($('subjectGuide').hidden,true);assert.equal($('previewImage').hidden,false);assert.equal($('subjectPanel').hidden,true);
console.log('PASS: categories, changing thumbnail pixels, combined effects, guided subject marking, reset and timer stop');
