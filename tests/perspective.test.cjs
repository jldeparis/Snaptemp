/* Validate the homography estimator, disk projection and actual image feature pipeline. */
const assert=require('node:assert/strict'),P=require('../perspective.js');
const w=240,h=180;
function correspondences(H){
  const pts=[];for(let y=20;y<h-10;y+=27)for(let x=20;x<w-10;x+=32){const q=P.project(H,(x-w/2)/w,(y-h/2)/w);pts.push({x,y,u:q.x*w+w/2,v:q.y*w+h/2});}
  return pts;
}
const I=[1,0,0,0,1,0,0,0],H=[1.04,.12,.04,-.08,.94,-.02,.35,-.24];
for(const transform of [I,H,[1.2,0,0,0,1.2,0,0,0],[.96,-.24,0,.24,.96,0,0,0],[1,0,0,0,1,0,-.45,.3]]){
  const pairs=correspondences(transform);for(let i=0;i<8;i++)pairs.push({x:20+i*15,y:25+i*7,u:220-i*12,v:155-i*11});
  const pose=P.estimate(pairs,w,h);assert.ok(pose);assert.ok(pose.inliers>=30);assert.ok(pose.rms<.01);
  assert.ok(pose.H.every((v,i)=>Math.abs(v-transform[i])<.001));
  const disk=P.disk(pose);assert.ok(disk);assert.equal(disk.ready,transform===I);
  if(transform===H){assert.ok(disk.marker.x>50&&disk.marker.y<50);assert.ok(disk.maxError>.1);assert.ok(Math.abs(disk.outline[0].x+disk.outline[24].x)>.05);}
}
assert.equal(P.estimate(correspondences(H).slice(0,7),w,h),null);
assert.equal(P.estimate(Array.from({length:12},(_,i)=>({x:20+i*12,y:50,u:25+i*12,v:54})),w,h),null);
assert.equal(P.estimate(correspondences([-1,0,0,0,1,0,0,0]),w,h),null);
assert.equal(P.disk(null),null);
let seed=123456;const random=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
const source=new Uint8ClampedArray(w*h*4);
// Textured asymmetric shapes with corners at different scales and contrasts.
const value=new Uint8Array(w*h).fill(60);
for(let i=0;i<120;i++){const x=Math.floor(random()*(w-20)),y=Math.floor(random()*(h-20)),a=4+Math.floor(random()*18),b=4+Math.floor(random()*18),v=30+Math.floor(random()*210);for(let j=y;j<Math.min(h,y+b);j++)for(let k=x;k<Math.min(w,x+a);k++)value[j*w+k]=v;}
for(let i=0;i<w*h;i++){source[i*4]=source[i*4+1]=source[i*4+2]=value[i];source[i*4+3]=255;}
const a=P.describe(source,w,h,true);assert.ok(a.length>=40);
function warp(H){
  const out=new Uint8ClampedArray(w*h*4);
  // Inverse mapping by solving the two projective equations at each output pixel.
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
    const u=(x-w/2)/w,v=(y-h/2)/w,A=H[0]-u*H[6],B=H[1]-u*H[7],C=H[3]-v*H[6],D=H[4]-v*H[7],E=u-H[2],F=v-H[5],det=A*D-B*C;
    const sx=(E*D-B*F)/det*w+w/2,sy=(A*F-E*C)/det*w+h/2,i=(y*w+x)*4;
    if(sx<0||sy<0||sx>=w-1||sy>=h-1){out[i+3]=255;continue;}
    const ix=Math.floor(sx),iy=Math.floor(sy),f=sx-ix,g=sy-iy,j=iy*w+ix,z=(1-g)*((1-f)*value[j]+f*value[j+1])+g*((1-f)*value[j+w]+f*value[j+w+1]);
    out[i]=out[i+1]=out[i+2]=z;out[i+3]=255;
  }
  return out;
}
for(const transform of [I,[1,0,.038,0,1,-.027,0,0],[.98,-.105,.015,.105,.98,-.012,.12,-.08]]){
  const b=P.describe(warp(transform),w,h),m=P.match(a,b),pose=P.estimate(m,w,h);
  console.log('Image registration:',a.length,b.length,m.length,pose?.inliers,pose?.rms);
  assert.ok(pose,'synthetic image registration failed');
  assert.ok(Math.abs(pose.H[2]-transform[2])<.018);assert.ok(Math.abs(pose.H[5]-transform[5])<.018);
  assert.ok(Math.abs(pose.H[0]-transform[0])<.08);assert.ok(Math.abs(pose.H[1]-transform[1])<.08);
}
// Independent patch verification is insensitive to corner count and exposure offset.
const model=P.evidence(source,w,h),identity=P.estimate(correspondences(I),w,h);
const exact=P.verify(model,source,identity);assert.equal(exact.score,100);assert.equal(exact.reliable,true);
assert.deepEqual(P.verify(model,source,{...identity,inliers:8,total:800}),exact);
const bright=Uint8ClampedArray.from(source,(v,i)=>i%4===3?v:Math.min(255,v*.8+20));
assert.ok(P.verify(model,bright,identity).score>=97);
const mismatch=new Uint8ClampedArray(source.length);
for(let i=0;i<w*h;i++){const z=Math.floor(random()*256);mismatch.set([z,z,z,255],i*4);}
assert.equal(P.verify(model,mismatch,identity).reliable,false);
const shifted=[1,0,.07,0,1,0,0,0],shiftPose=P.estimate(correspondences(shifted),w,h);
const shiftedQuality=P.verify(model,warp(shifted),shiftPose);assert.ok(shiftedQuality.reliable);assert.ok(shiftedQuality.score<82);
const foreground=source.slice();for(let y=0;y<h;y++)for(let x=0;x<w;x++)if(x<60||x>=180||y<40||y>=140)foreground[(y*w+x)*4+3]=0;
const masked=P.evidence(foreground,w,h),changed=source.slice();
for(let y=0;y<h;y++)for(let x=0;x<w;x++)if(x<60||x>=180||y<40||y>=140){const i=(y*w+x)*4;changed[i]=255-changed[i];changed[i+1]=255-changed[i+1];changed[i+2]=255-changed[i+2];}
assert.equal(P.verify(masked,changed,identity).score,100);
assert.ok(P.verify(model,changed,identity).score<90);
assert.equal(P.describe(new Uint8ClampedArray(w*h*4),w,h).length,0);
console.log('PASS: planar projective pose, outliers, degeneracy, disk asymmetry and image feature registration');
