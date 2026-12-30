const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const a=require('../alignment.js');
const w=144,h=100;
const vertices=[[36,25],[62,21],[70,38],[83,41],[79,66],[55,75],[41,62],[29,49],[36,25]];
const p=[];
for(let i=1;i<vertices.length;i++){
  const [x,y]=vertices[i-1],[u,v]=vertices[i],n=Math.ceil(Math.hypot(u-x,v-y));
  for(let j=0;j<n;j++)p.push({x:Math.round(x+(u-x)*j/n),y:Math.round(y+(v-y)*j/n)});
}
const cx=p.reduce((s,v)=>s+v.x,0)/p.length,cy=p.reduce((s,v)=>s+v.y,0)/p.length;
function map(...poses){
  const m=new Uint8Array(w*h);
  for(const [dx,dy,k] of poses)for(const v of p){
    const x=Math.round(cx+(v.x-cx)*k+dx),y=Math.round(cy+(v.y-cy)*k+dy);
    if(x>=0&&x<w&&y>=0&&y<h)m[y*w+x]=1;
  }
  return m;
}
function result(...poses){return a.match(p,map(...poses),w,h);}
const perfect=result([0,0,1]);assert.equal(perfect.reliable,true);assert.equal(perfect.score,100);assert.equal(a.hint(perfect),'Cadrage proche');
const right=result([12,-6,1]);assert.equal(right.reliable,true);assert.ok(Math.abs(right.dx-12)<=3);assert.ok(Math.abs(right.dy+6)<=3);assert.equal(a.hint(right),'Ramenez le sujet à gauche');
assert.equal(a.hint(result([-12,0,1])),'Ramenez le sujet à droite');
assert.equal(a.hint(result([0,12,1])),'Ramenez le sujet vers le haut');
assert.equal(a.hint(result([0,-12,1])),'Ramenez le sujet vers le bas');
assert.equal(a.hint(result([0,0,.8])),'Rapprochez-vous du sujet');
assert.equal(a.hint(result([0,0,1.2])),'Éloignez-vous du sujet');
// Arrows describe the direction to aim the phone, not the apparent subject motion.
for(const [dx,dy,glyph] of [[12,0,'→'],[-12,0,'←'],[0,-12,'↑'],[0,12,'↓'],[12,-12,'↗'],[-12,-12,'↖'],[12,12,'↘'],[-12,12,'↙']]){
  const g=a.guide(result([dx,dy,1]));assert.equal(g.kind,'direction');assert.equal(g.glyph,glyph);assert.match(g.label,/^Visez /);
}
assert.equal(a.guide(result([0,0,.8])).label,'Rapprochez le téléphone');
assert.equal(a.guide(result([0,0,1.2])).label,'Éloignez le téléphone');
assert.equal(a.guide(perfect).kind,'close');
const uneven=[...p,...p.filter(v=>v.x<45).flatMap(v=>Array(20).fill(v))];
assert.deepEqual(a.match(uneven,map([0,0,1]),w,h),perfect);
assert.deepEqual(a.match(uneven,map([12,-6,1]),w,h),right);
const visual={method:'perspective',reliable:true,score:90,confidence:.85,dx:0,dy:0,scale:1,width:w,height:h};
assert.equal(a.marker(visual).ready,true);assert.equal(a.marker({...visual,confidence:.4}).ready,false);

assert.deepEqual(a.marker(perfect),{x:50,y:50,ready:true});
const offset=a.marker(right);assert.ok(offset.x>50&&offset.y<50);assert.equal(offset.ready,false);
assert.ok(a.marker(result([-12,12,1])).x<50);
assert.equal(a.marker({...perfect,score:81}).ready,false);
assert.equal(a.marker({...perfect,scale:1.2}).ready,false);
assert.equal(a.marker({reliable:false}),null);
assert.equal(a.marker({...perfect,width:0}),null);
assert.equal(a.guide(result([-24,0,1],[24,0,1])).glyph,'');
assert.equal(a.guide({...perfect,score:50}).glyph,'');
assert.equal(result([-24,0,1],[24,0,1]).reliable,false);
assert.equal(a.match(p,map([-24,0,1],[24,0,1]),w,h,true,true).reliable,false);
assert.equal(a.match(p,new Uint8Array(w*h),w,h).reason,'scene');
assert.equal(a.match(p,new Uint8Array(w*h).fill(1),w,h).reason,'scene');
assert.equal(a.match([],map([0,0,1]),w,h).reason,'reference');
assert.equal(a.sample(new Uint8Array(w*h).fill(1),w,h).length,360);
assert.deepEqual([...a.alphaMap(Uint8Array.from([0,0,0,0,255,255,255,128]),2,1)],[0,1]);
assert.equal(a.distanceField(map([0,0,1]),w,h)[p[0].y*w+p[0].x],0);
// Verify that the optional guide releases its scheduled work when hidden.
const html=fs.readFileSync(require('node:path').join(__dirname,'../index.html'),'utf8');
const els=new Map();const $=id=>{if(!els.has(id))els.set(id,{classList:{toggle(){}},setAttribute(k,v){this[k]=v;},dataset:{},style:{}});return els.get(id);};
let scheduled=0,cleared=0,dialog=false;
const c={$,SnapAlignment:a,SnapReference:require('../reference.js'),prefs:{poseGuide:false},perspectiveTarget:null,reference:{},referenceVisible:true,alignmentEnabled:true,alignmentTimer:null,alignmentTarget:{},autoCapture:null,autoNotice:'',demo:false,stream:null,video:{videoWidth:144,videoHeight:100},busy:false,referenceAligning:false,hasSource:()=>true,document:{visibilityState:'visible',querySelector:()=>dialog?{}:null},setTimeout:()=>++scheduled,clearTimeout:()=>cleared++};
vm.createContext(c);vm.runInContext(html.slice(html.indexOf('function stopAlignmentTimer()'),html.indexOf('function syncReferencePreview()')),c);
c.renderAlignmentDirection(a.guide(right));assert.equal($('alignmentArrow').hidden,false);assert.equal($('alignmentArrow').textContent,'↗');assert.equal($('alignmentFeedback').dataset.state,'direction');
c.renderAlignmentDirection(a.guide({reliable:false,reason:'scene',detail:'dense'}));assert.equal($('alignmentArrow').hidden,true);assert.equal($('alignmentArrow').textContent,'');
c.renderAlignmentMarker(right,{x:10,y:30,width:300,height:200});assert.equal($('alignmentMarker').hidden,false);assert.equal($('alignmentMarker').style.top,'30px');assert.equal($('alignmentMovingDot').style.left,offset.x+'%');
c.renderAlignmentMarker(perfect,{x:20,y:10,width:100,height:200});assert.equal($('alignmentMarker').dataset.ready,'true');assert.equal($('alignmentMovingDot').style.left,'50%');assert.equal($('alignmentMovingDot').style.top,'50%');
const geometry={marker:{x:58,y:44},outline:[{x:1,y:0},{x:0,y:1},{x:-.5,y:0},{x:0,y:-1}],north:{x:0,y:-1},ready:false};
c.prefs.poseGuide=true;c.renderAlignmentMarker(perfect,{x:10,y:30,width:300,height:200},geometry);assert.equal($('alignmentMovingDot').style.left,'58%');assert.equal($('alignmentMarker').dataset.ready,'false');assert.match($('alignmentDiskPath').d,/L-7.50 0.00/);assert.notEqual($('alignmentDiskNorth').d,'');
c.renderAlignmentMarker(perfect,{x:0,y:0,width:300,height:400});assert.equal($('alignmentMarker').dataset.ready,'false');assert.notEqual($('alignmentDiskNorth').d,'');
const provisional={...geometry,provisional:true,ready:false};
c.renderAlignmentMarker({reliable:false},{x:0,y:0,width:300,height:400},provisional);assert.equal($('alignmentMarker').hidden,false);assert.equal($('alignmentMarker').dataset.estimate,'true');assert.equal($('alignmentMarker').dataset.ready,'false');
c.renderAlignmentMarker({reliable:false},{x:0,y:0,width:300,height:400});assert.equal($('alignmentMarker').hidden,false);assert.equal($('alignmentMarker').dataset.unavailable,'true');assert.equal($('alignmentMarker').dataset.ready,'false');
c.referenceVisible=false;assert.equal(c.alignmentActive(),true);c.referenceVisible=true;
Object.assign($('cameraView'),{clientWidth:400,clientHeight:800});$('alignmentMarker').hidden=true;c.showAlignmentTarget();assert.equal($('alignmentMarker').hidden,false);assert.equal($('alignmentMarker').dataset.unavailable,'true');
c.prefs.poseGuide=false;
c.renderAlignmentMarker({reliable:false},{x:0,y:0,width:300,height:400});assert.equal($('alignmentMarker').hidden,true);
c.renderAlignmentMarker(right,{x:0,y:0,width:300,height:400});c.refreshAlignmentGuide();assert.equal(c.alignmentTimer,1);
c.busy=true;c.alignmentTick();assert.equal($('alignmentFeedback').hidden,true);assert.equal($('alignmentMarker').hidden,true);assert.equal(c.alignmentTimer,2);
c.busy=false;dialog=true;assert.equal(c.alignmentActive(),false);
dialog=false;c.document.visibilityState='hidden';c.refreshAlignmentGuide();assert.equal(c.alignmentTimer,null);assert.equal(c.alignmentTarget,null);assert.equal(cleared,1);
c.document.visibilityState='visible';c.alignmentEnabled=false;c.refreshAlignmentGuide();assert.equal(c.alignmentTimer,null);
console.log('PASS: alignment translation, scale, ambiguity, edge masks and lifecycle');
