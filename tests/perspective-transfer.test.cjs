/* Exercise the actual UI-to-worker payload boundary with native structured clone. */
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const A=require('../alignment.js'),P=require('../perspective.js');
const html=fs.readFileSync(require('node:path').join(__dirname,'../index.html'),'utf8');
const w=120,h=240,rgba=new Uint8ClampedArray(w*h*4);
let seed=123456;
for(let i=0;i<rgba.length;i+=4){seed=(Math.imul(seed,1664525)+1013904223)>>>0;rgba[i]=rgba[i+1]=rgba[i+2]=seed>>>24;rgba[i+3]=255;}
const features=P.describe(rgba,w,h,true),evidence=P.evidence(rgba,w,h);
assert.ok(features.length>=8);assert.ok(evidence.cells.length>=6);
const target={features,evidence,source:{canvas:{nonCloneable(){}}},mask:{data:new Uint8Array(32)},key:'cache-only'};
assert.throws(()=>structuredClone(target),{name:'DataCloneError'});
const state={cache:{},pending:{},poseFailed:false},messages=[];
const c=vm.createContext({
  geometricKey:()=> 'same',geometricWorker:(key,kind)=>{assert.equal(kind,'pose');return state;},
  getPerspectiveTarget:(width,height)=>{assert.equal(width,w);assert.equal(height,h);return target;},
  perspectiveLive:null,document:{createElement:()=>({getContext:()=>({drawImage(){},getImageData:()=>({data:rgba})})})},
  demo:false,video:{currentTime:3.5},facing:'environment',prefs:{mirror:false},autoCapture:null,SnapAlignment:A,
  submitGeometry:(s,kind,observation,payload)=>{assert.equal(s,state);messages.push(structuredClone({kind,observation,...payload}));}
});
vm.runInContext(html.slice(html.indexOf('function measurePerspective('),html.indexOf('function showAlignmentTarget()')),c);
assert.equal(c.measurePerspective(w,h),null);
const m=messages[0];assert.equal(m.kind,'pose');assert.deepEqual(Object.keys(m.target).sort(),['evidence','features']);
assert.equal(m.observation.frame,3.5);assert.equal(m.rgba.length,rgba.length);
assert.ok(m.target.features[0].descriptors[0] instanceof Float32Array);
const responses=[];
const worker=vm.createContext({performance,postMessage:data=>responses.push(structuredClone(data)),SnapAlignment:A,SnapPerspective:P});
worker.self=worker;worker.importScripts=()=>{};
vm.runInContext(fs.readFileSync(require('node:path').join(__dirname,'../alignment-worker.js'),'utf8'),worker);
worker.onmessage({data:{...m,id:1}});
const result=responses[0];assert.ok(!result.error,result.error);assert.ok(result.geometry,'same image should verify planar registration');assert.ok(result.geometry.quality.reliable);assert.ok(result.geometry.ready);
console.log('PASS: actual perspective UI payload excludes non-cloneable reference; structured-clone round trip and verified identity pose');
