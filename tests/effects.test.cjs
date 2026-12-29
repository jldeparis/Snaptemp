/* Exercise every filter and texture, pixel invariants and animation. */
const assert=require('node:assert/strict'),fx=require('../effects.js');
const w=96,h=64;const input=new Uint8ClampedArray(w*h*4);for(let y=0;y<h;y++)for(let x=0;x<w;x++){let i=(y*w+x)*4;input[i]=(x*7+y*13)%256;input[i+1]=(x*3+y*17)%256;input[i+2]=(x*19+y*5)%256;input[i+3]=255;}
function run(config,time=100){return fx.apply(new Uint8ClampedArray(input),w,h,fx.normalize(config),time);}
assert.deepEqual(run({look:'none',texture:'none'}),input);
assert.deepEqual(run({look:'negative',amount:0,texture:'grain',textureAmount:0}),input);
const negative=run({look:'negative',amount:100});for(let i=0;i<input.length;i+=4){assert.equal(negative[i],255-input[i]);assert.equal(negative[i+1],255-input[i+1]);assert.equal(negative[i+2],255-input[i+2]);assert.equal(negative[i+3],255);}
for(const look of Object.keys(fx.looks)){for(const texture of Object.keys(fx.textures)){const result=run({look,texture,amount:80,textureAmount:55});assert.equal(result.length,input.length);for(let i=3;i<result.length;i+=4)assert.equal(result[i],255);if(look!=='none'||texture!=='none')assert.notDeepEqual(result,input,`${look}/${texture}`);}}
for(const look of ['glitch','wave'])assert.notDeepEqual(run({look,amount:100},100),run({look,amount:100},1700));
assert.notDeepEqual(run({texture:'pulse',textureAmount:100},100),run({texture:'pulse',textureAmount:100},1700));
assert.equal(fx.normalize({look:'missing',amount:200}).look,'none');assert.equal(fx.normalize({amount:200}).amount,100);
console.log(`PASS: ${Object.keys(fx.looks).length*Object.keys(fx.textures).length} combinations, original preservation, exact inversion, alpha, animated effects and bounds`);

/* Coverage for categorized looks, compositing, GIF timelines and input immutability. */
assert.equal(Object.keys(fx.looks).length-1,36);
assert.equal(Object.keys(fx.motions).length-1,10);
const listed=Object.values(fx.groups).flatMap(g=>g.ids).filter(id=>id!=='none');
assert.deepEqual([...listed].sort(),Object.keys(fx.looks).filter(id=>id!=='none').sort());
const combo=run({look:'negative',amount:100,secondLook:'negative',secondAmount:100});
assert.deepEqual(combo,input);
const chain=run({look:'pencil',amount:65});
fx.apply(chain,w,h,{look:'cyanotype',amount:80,texture:'grain',textureAmount:35},100);
assert.deepEqual(chain,run({look:'pencil',amount:65,secondLook:'cyanotype',secondAmount:80,texture:'grain',textureAmount:35}));
assert.deepEqual(run({look:'watercolor',amount:0,secondLook:'oil',secondAmount:0}),input);
const frames=Array.from({length:5},(_,n)=>{const pixels=new Uint8ClampedArray(input);for(let i=0;i<pixels.length;i+=4){pixels[i]=(pixels[i]+n*27)%256;pixels[i+1]=(pixels[i+1]+n*43)%256;pixels[i+3]=(i/4)%251;}return pixels;});
const raw={width:w,height:h,frames,delays:[12,13,12,13,14]},saved=frames.map(p=>p.slice());
for(const motion of Object.keys(fx.motions)){
  const c=fx.normalize({motion,motionAmount:100}),p=fx.framePlan(raw,c);
  assert.equal(p.frames.length,motion==='boomerang'?8:5,motion);
  assert.equal(p.duration,p.frames.reduce((t,e)=>t+e.delay*10,0));
  const results=p.frames.map(e=>fx.renderFrame(raw,e,c));
  for(let n=0;n<results.length;n++){
    assert.equal(results[n].length,input.length);
    for(let i=3;i<input.length;i+=4)assert.equal(results[n][i],frames[p.frames[n].index][i],motion);
  }
  if(!['none','boomerang','stop'].includes(motion))assert.ok(results.some((result,i)=>!result.every((v,k)=>v===frames[p.frames[i].index][k])),motion);
  const zero=fx.framePlan(raw,{motion,motionAmount:0});
  assert.deepEqual(zero.frames.map(e=>e.index),[0,1,2,3,4]);
  assert.deepEqual(fx.renderFrame(raw,zero.frames[2],{motion,motionAmount:0}),frames[2]);
}
assert.deepEqual(fx.framePlan(raw,{motion:'boomerang'}).frames.map(e=>e.index),[0,1,2,3,4,3,2,1]);
assert.deepEqual(fx.framePlan(raw,{motion:'boomerang'}).frames.map(e=>e.delay),[12,13,12,13,14,13,12,13]);
assert.deepEqual(fx.framePlan(raw,{motion:'stop',motionAmount:100}).frames.map(e=>e.index),[0,0,0,0,4]);
assert.deepEqual(frames,saved);
assert.deepEqual(fx.renderFrame(raw,fx.framePlan(raw,{}).frames[0],{}),frames[0]);
console.log('PASS: 36 looks categorized, combined looks, 10 temporal effects, frame timing, immutable RGBA sources and zero intensity');
