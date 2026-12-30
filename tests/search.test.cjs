/* Directional shape search: asymmetric shapes, background clutter and roll. */
const assert=require('node:assert/strict');
const a=require('../alignment.js'),w=144,h=100;
const vertices=[[36,25],[62,21],[70,38],[83,41],[79,66],[55,75],[41,62],[29,49],[36,25]];
const p=[];
for(let i=1;i<vertices.length;i++){
  const [x,y]=vertices[i-1],[u,v]=vertices[i],n=Math.ceil(Math.hypot(u-x,v-y));
  for(let j=0;j<n;j++)p.push({x:Math.round(x+(u-x)*j/n),y:Math.round(y+(v-y)*j/n)});
}
function map(...poses){
  const m=new Uint8Array(w*h);
  for(const [dx,dy,k,angle] of poses){
    const t=angle*Math.PI/180;
    for(const {x,y} of p){
      const i=Math.round(55+(x-55)*k*Math.cos(t)-(y-48)*k*Math.sin(t)+dx),j=Math.round(48+(x-55)*k*Math.sin(t)+(y-48)*k*Math.cos(t)+dy);
      if(i>=0&&i<w&&j>=0&&j<h)m[j*w+i]=1;
    }
  }
  return m;
}
const ref=a.sample(map([0,0,1,0]),w,h);
for(const [dx,dy,k,angle] of [[0,0,1,15],[0,0,1,-25],[12,-8,.85,22],[0,0,1,35]]){
  const r=a.match(ref,map([dx,dy,k,angle]),w,h);
  assert.equal(r.reliable,true);assert.ok(Math.abs(r.angle-angle)<=5);assert.ok(Math.abs(r.dx-dx)<=3);assert.ok(Math.abs(r.dy-dy)<=3);assert.ok(Math.abs(r.scale-k)<=.07);
  assert.ok(r.best>r.score);assert.equal(a.marker(r).ready,false);
}
const rotated=a.match(ref,map([0,0,1,15]),w,h);assert.equal(a.guide(rotated).glyph,'↻');assert.equal(a.guide({...rotated,angle:-15}).glyph,'↺');
const clean=a.match(ref,map([0,0,1,0]),w,h),clutter=map([0,0,1,0]);
for(let y=8;y<h;y+=12)for(let x=0;x<w;x++)if(x<20||x>100)clutter[y*w+x]=1;
const noisy=a.match(ref,clutter,w,h);assert.equal(noisy.score,clean.score);assert.equal(noisy.reliable,true);
assert.equal(a.match(ref,map([-24,0,1,0],[24,0,1,0]),w,h).reliable,false);
const lines=new Uint8Array(w*h);
for(let x=10;x<40;x++)lines[20*w+x]=1;
for(let y=35;y<65;y++)lines[y*w+70]=1;
const angles=a.orientations(lines,w,h);assert.equal(angles[20*w+25],0);assert.equal(angles[50*w+70],4);assert.equal(angles[0],255);
assert.equal(a.match(ref,lines,w,h).reliable,false);
assert.equal(a.marker({...clean,angle:7.5}).ready,false);
console.log('PASS: axial orientations, signed rotation, combined pose, clutter, duplicate targets and roll gate');
// Planar affine fallback on densely sampled asymmetric silhouettes.
function affineMap(A,dx=0,dy=0){
  const m=new Uint8Array(w*h);
  for(let i=1;i<vertices.length;i++){
    const [x,y]=vertices[i-1],[u,v]=vertices[i],n=Math.ceil(Math.hypot(u-x,v-y)*2);
    for(let j=0;j<n;j++){
      const X=x+(u-x)*j/n-55,Y=y+(v-y)*j/n-48,xx=Math.round(55+A[0]*X+A[1]*Y+dx),yy=Math.round(48+A[2]*X+A[3]*Y+dy);
      if(xx>=0&&xx<w&&yy>=0&&yy<h)m[yy*w+xx]=1;
    }
  }
  return m;
}
const affineRef=a.sample(affineMap([1,0,0,1]),w,h);
for(const A of [[1.22,0,0,.82],[.8,0,0,1.25],[1.15,.22,.22,1.15]]){
  const r=a.match(affineRef,affineMap(A),w,h,true),d=r.deformation;
  assert.ok(d,'expected measured deformation');
  assert.equal(d.provisional,true);assert.equal(d.ready,false);
  assert.ok(d.confidence>=.70&&d.improvement>=.07);
  assert.ok(Math.abs(d.outline[0].x-A[0])<.15&&Math.abs(d.outline[0].y-A[2])<.15);
  assert.ok(Math.abs(d.north.x+A[1])<.15&&Math.abs(d.north.y+A[3])<.15);
}
assert.equal(a.match(affineRef,affineMap([1,0,0,1]),w,h,true).deformation,undefined);
assert.equal(a.match(affineRef,affineMap([1.22,0,0,.82]),w,h,false).deformation,undefined);
const left=affineMap([.8,0,0,1.25],-26),right=affineMap([.8,0,0,1.25],26);
for(let i=0;i<left.length;i++)left[i]|=right[i];
assert.equal(a.match(affineRef,left,w,h,true).deformation,undefined);
assert.equal(a.match(affineRef,lines,w,h,true).deformation,undefined);
console.log('PASS: horizontal, vertical and oblique affine ellipse, identity, disabled mode and duplicate rejection');
