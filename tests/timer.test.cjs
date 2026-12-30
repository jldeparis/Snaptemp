/* Verify the capture delay setting, persistence and countdown using the application code. */
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const html=fs.readFileSync(require('node:path').join(__dirname,'../index.html'),'utf8');
const controls=html.match(/<section class="controls"[\s\S]*?<\/section>/)[0];
const settings=html.match(/<dialog id="settings"[\s\S]*?<\/dialog>/)[0];
assert.ok(!controls.includes('Retardateur')&&!controls.includes('captureDelay'));
assert.match(settings,/<select id="captureDelay">/);
assert.deepEqual([...settings.match(/<select id="captureDelay">([\s\S]*?)<\/select>/)[1].matchAll(/value="(\d+)"/g)].map(m=>Number(m[1])),[0,3,5,10]);
const prefsCode=html.slice(html.indexOf('const prefs='),html.indexOf('// Device IDs are stored locally'));
const takeCode=html.slice(html.indexOf('async function take(immediate=false){'),html.indexOf('function renderGallery(){'));
const handler=html.split('\n').find(l=>l.startsWith("for(const [id,key] of [['captureDelay','delay']"));
function create(stored){
  const elements=new Map(),numbers=[],captures=[];let clock=0,saved=JSON.stringify(stored);
  const $=id=>{if(!elements.has(id)){const classes=new Set();const e={classes,classList:{toggle(name,on){if(on)classes.add(name);else classes.delete(name);}},setAttribute(){}};if(id==='countdown')Object.defineProperty(e,'textContent',{set:n=>numbers.push(n)});elements.set(id,e);}return elements.get(id);};
  const isCapturing=()=>{$('captureApp');return $('captureApp').classes.has('capturing');};
  const checkCapture=()=>{assert.equal(isCapturing(),true);assert.equal($('cancel').hidden,false);};
  const ctx=vm.createContext({$,document:{querySelectorAll:()=>[]},localStorage:{getItem:()=>saved,setItem:(key,value)=>{assert.equal(key,'snaptempo-prefs');saved=value;}},performance:{now:()=>clock},setTimeout:(fn,ms)=>{checkCapture();clock+=ms;fn();},console,Blob,updateReferenceOverlay(){},refreshCameraControls(){},beep(){},flash(){},captureCanvas:()=>{checkCapture();return {width:1,height:1,toBlob:fn=>fn(new Blob(['photo']))};},draw:()=>({getImageData:()=>({data:new Uint8ClampedArray(4)})}),GifEncoder:class{addFrame(){}finish(){return new Blob(['gif']);}},addCapture:(blob,mode)=>captures.push({blob,mode})});
  vm.runInContext(prefsCode+'\n'+takeCode+'\n'+handler+'\nrefresh();',ctx);
  return {ctx,$,numbers,captures,isCapturing,stored:()=>JSON.parse(saved)};
}
(async()=>{
  assert.equal(create({}).$('captureDelay').value,3);
  assert.equal(create({delay:7}).$('captureDelay').value,3);
  const quick=create({delay:0});
  for(const delay of [3,5,10,0]){vm.runInContext('cycleDelay()',quick.ctx);assert.equal(quick.stored().delay,delay);assert.equal(quick.$('quickDelay').textContent,delay+' s');}
  vm.runInContext('busy=true;cycleDelay()',quick.ctx);assert.equal(quick.stored().delay,0);
  for(const mode of ['photo','selfie','gif'])for(const delay of [0,3,5,10]){
    const a=create({mode,sound:false,delay:3,duration:2,fps:4});
    a.$('captureDelay').onchange({target:{value:String(delay)}});
    assert.equal(a.stored().delay,delay);
    const b=create(a.stored());
    assert.equal(b.$('captureDelay').value,delay);
    vm.runInContext('busy=true;refresh()',b.ctx);assert.equal(b.$('captureDelay').disabled,true);
    vm.runInContext('busy=false;demo=true;refresh()',b.ctx);assert.equal(b.$('captureDelay').disabled,false);
    assert.equal(b.isCapturing(),false);
    await vm.runInContext('take()',b.ctx);
    assert.equal(b.isCapturing(),false);assert.equal(b.$('cancel').hidden,true);
    assert.deepEqual(b.numbers,Array.from({length:delay},(_,i)=>delay-i));
    assert.deepEqual(b.captures.map(x=>x.mode),[mode]);
  }
  const automatic=create({delay:5,sound:false});
  vm.runInContext('demo=true;refresh()',automatic.ctx);
  await vm.runInContext('take(true)',automatic.ctx);
  assert.deepEqual(automatic.numbers,[]);
  assert.equal(automatic.captures.length,1);
  assert.equal(automatic.stored().delay,5);
  const canceled=create({delay:3,sound:false});vm.runInContext('demo=true;refresh()',canceled.ctx);
  const pending=vm.runInContext('take()',canceled.ctx);assert.equal(canceled.isCapturing(),true);
  vm.runInContext('cancel()',canceled.ctx);await pending;
  assert.equal(canceled.isCapturing(),false);assert.equal(canceled.$('cancel').hidden,true);assert.equal(canceled.captures.length,0);
  const failed=create({delay:0,sound:false});vm.runInContext('demo=true;refresh();captureCanvas=()=>{throw new Error("test failure")};console={error(){}};',failed.ctx);
  await vm.runInContext('take()',failed.ctx);assert.equal(failed.isCapturing(),false);assert.equal(failed.$('cancel').hidden,true);assert.equal(failed.captures.length,0);
  console.log('PASS: delay configuration, capture visibility across all 3 modes, restoration after success/cancellation/error');
})().catch(e=>{console.error(e);process.exitCode=1;});
