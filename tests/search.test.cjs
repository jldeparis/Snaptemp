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
