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
