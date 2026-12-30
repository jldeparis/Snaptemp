/* Low-resolution contour matching for local, advisory camera framing. */
(function(root){
  'use strict';
  function sample(binary,w,h,limit=360){
    const size=Math.max(4,Math.round(Math.max(w,h)/16)),cells=new Map();
    for(let i=0;i<binary.length;i++)if(binary[i]){
      const x=i%w,y=Math.floor(i/w),key=Math.floor(x/size)+','+Math.floor(y/size);
      if(!cells.has(key))cells.set(key,[]);cells.get(key).push({x,y});
    }
    const groups=[...cells.values()],points=[];
    // Round-robin spatial allocation keeps isolated, informative regions represented.
    for(let j=0;points.length<limit;j++){
      let added=false;
      for(const g of groups){if(j>=g.length)continue;const i=(j%2===0)?j/2:g.length-1-(j-1)/2;points.push(g[i]);added=true;if(points.length>=limit)break;}
      if(!added)break;
    }
    return points;
  }
  function alphaMap(rgba,w,h){const mask=new Uint8Array(w*h);for(let i=0;i<mask.length;i++)mask[i]=rgba[4*i+3]>=12?1:0;return mask;}
  function edgeMap(edges,w,h){
    let max=0;for(const value of edges)max=Math.max(max,value);
    const threshold=Math.max(16,Math.min(48,max*.24)),map=new Uint8Array(w*h);
    for(let i=0;i<map.length;i++)map[i]=edges[i]>=threshold?1:0;
    return map;
  }
  function distanceField(map,w,h){
    const d=new Uint16Array(w*h);d.fill(30000);for(let i=0;i<d.length;i++)if(map[i])d[i]=0;
    for(let y=0;y<h;y++)for(let x=0;x<w;x++){
      const i=y*w+x;let v=d[i];
      if(x)v=Math.min(v,d[i-1]+3);
      if(y){v=Math.min(v,d[i-w]+3);if(x)v=Math.min(v,d[i-w-1]+4);if(x+1<w)v=Math.min(v,d[i-w+1]+4);}
      d[i]=v;
    }
    for(let y=h-1;y>=0;y--)for(let x=w-1;x>=0;x--){
      const i=y*w+x;let v=d[i];if(x+1<w)v=Math.min(v,d[i+1]+3);
      if(y+1<h){v=Math.min(v,d[i+w]+3);if(x)v=Math.min(v,d[i+w-1]+4);if(x+1<w)v=Math.min(v,d[i+w+1]+4);}
      d[i]=v;
    }
    return d;
  }
  function match(points,map,w,h){
    if(w<16||h<16||!points||points.length<12||map.length!==w*h)return {reliable:false,reason:'reference'};
    if(!map.some(Boolean))return {reliable:false,reason:'scene',detail:'weak'};
    const unique=[...new Map(points.filter(p=>Number.isFinite(p.x)&&Number.isFinite(p.y)&&p.x>=0&&p.x<w&&p.y>=0&&p.y<h).map(p=>[Math.round(p.y)*w+Math.round(p.x),{x:Math.round(p.x),y:Math.round(p.y)}])).values()];
    if(unique.length<12)return {reliable:false,reason:'reference'};
    const size=Math.max(4,Math.round(Math.max(w,h)/16)),cells=new Map();
    for(const p of unique){const key=Math.floor(p.x/size)+','+Math.floor(p.y/size);if(!cells.has(key))cells.set(key,[]);cells.get(key).push(p);}
    if(cells.size<4)return {reliable:false,reason:'reference'};
    const groups=[...cells.values()],weighted=groups.flatMap(g=>g.map(p=>({...p,weight:1/(groups.length*g.length)})));
    const cx=weighted.reduce((s,p)=>s+p.x*p.weight,0),cy=weighted.reduce((s,p)=>s+p.y*p.weight,0);
    const d=distanceField(map,w,h),long=Math.max(w,h),tolerance=Math.max(2.5,long*.022),radius=tolerance*3;
    // Reject a saturated distance field: no distinguishable spatial structure.
    if(!d.some(v=>v>radius*1.5))return {reliable:false,reason:'scene',detail:'dense'};
    function evaluate(dx,dy,scale){
      let sum=0;
      for(const p of weighted){
        const x=Math.round(cx+(p.x-cx)*scale+dx),y=Math.round(cy+(p.y-cy)*scale+dy);
        if(x<0||x>=w||y<0||y>=h)continue;
        sum+=p.weight*Math.max(0,1-d[y*w+x]/radius);
      }
      return {dx,dy,scale,score:Math.min(1,sum)};
    }
    const current=evaluate(0,0,1),step=Math.max(3,Math.round(long*.04)),rx=Math.max(step,Math.round(w*.23)),ry=Math.max(step,Math.round(h*.23));
    const coarse=[];let best=current;
    for(const scale of [.72,.82,.92,1,1.1,1.2,1.3]){
      for(let y=-Math.floor(ry/step)*step;y<=ry;y+=step)for(let x=-Math.floor(rx/step)*step;x<=rx;x+=step){
        const candidate=evaluate(x,y,scale);coarse.push(candidate);if(candidate.score>best.score)best=candidate;
      }
    }
    const seed=best,half=Math.max(1,Math.floor(step/2));
    for(const scale of [seed.scale-.08,seed.scale-.04,seed.scale,seed.scale+.04,seed.scale+.08]){
      if(scale<.65||scale>1.38)continue;
      for(let y=-step;y<=step;y+=half)for(let x=-step;x<=step;x+=half){
        const dx=seed.dx+x,dy=seed.dy+y;if(Math.abs(dx)>rx||Math.abs(dy)>ry)continue;
        const candidate=evaluate(dx,dy,scale);if(candidate.score>best.score)best=candidate;
      }
    }
    const separation=Math.max(5,long*.065);
    const rival=coarse.filter(c=>Math.hypot(c.dx-best.dx,c.dy-best.dy)>separation||Math.abs(c.scale-best.scale)>=.17).reduce((max,c)=>Math.max(max,c.score),0);
    const margin=best.score-rival;
    const reliable=best.score>=.56&&margin>=(best.score>=.86?.035:.065);
    return {reliable,reason:reliable?'ok':'ambiguous',score:Math.round(current.score*100),best:Math.round(best.score*100),margin,dx:best.dx,dy:best.dy,scale:best.scale,width:w,height:h};
  }
  function hint(result){
    if(!result.reliable)return result.reason==='reference'?'Référence peu contrastée':result.reason==='scene'?'Contours de la scène insuffisants':'Repère ambigu — ajustez le cadrage';
    const {dx,dy,scale,width,height,score}=result;
    if(Math.abs(dx)/width>.04||Math.abs(dy)/height>.04){
      if(Math.abs(dx)/width>=Math.abs(dy)/height)return dx>0?'Ramenez le sujet à gauche':'Ramenez le sujet à droite';
      return dy>0?'Ramenez le sujet vers le haut':'Ramenez le sujet vers le bas';
    }
    if(scale<.90)return 'Rapprochez-vous du sujet';
    if(scale>1.1)return 'Éloignez-vous du sujet';
    return score>=75?'Cadrage proche':'Ajustez légèrement le cadrage';
  }
  // The displacement is the subject's position relative to the reference.
  // Aim the phone in that direction so the subject moves back toward the reference.
  function guide(result){
    if(!result?.reliable){
      const label=result?.reason==='reference'?'Référence peu contrastée':result?.reason==='scene'?(result.detail==='dense'?'Trop de contours dans la scène':'Contours de la scène insuffisants'):'Référence non reconnue';
      return {kind:'unknown',glyph:'',label};
    }
    const {dx,dy,scale,width,height,score}=result;
    const x=Math.abs(dx)/width>.025?Math.sign(dx):0,y=Math.abs(dy)/height>.025?Math.sign(dy):0;
    if(x||y){
      const directions={
        '1,0':['→','à droite'],'-1,0':['←','à gauche'],'0,-1':['↑','en haut'],'0,1':['↓','en bas'],
        '1,-1':['↗','en haut à droite'],'-1,-1':['↖','en haut à gauche'],'1,1':['↘','en bas à droite'],'-1,1':['↙','en bas à gauche']
      };
      const [glyph,direction]=directions[x+','+y];
      return {kind:'direction',glyph,label:'Visez '+direction};
    }
    if(scale<.92)return {kind:'distance',glyph:'← →',label:'Rapprochez le téléphone'};
    if(scale>1.08)return {kind:'distance',glyph:'→ ←',label:'Éloignez le téléphone'};
    if(score>=75)return {kind:'close',glyph:'◎',label:'Cadrage proche'};
    return {kind:'unknown',glyph:'',label:'Contours différents de la référence'};
  }
  // Coordinates use the actual displayed camera frame and the measured image offset.
  function evidenceReady(result){return result?.method==='perspective'?Number.isFinite(result.confidence)&&result.confidence>=.72:Number.isFinite(result?.margin)&&result.margin>=.065;}
  function marker(result){
    if(!result?.reliable||![result.dx,result.dy,result.width,result.height,result.scale,result.score].every(Number.isFinite)||result.width<=0||result.height<=0)return null;
    const clamp=v=>Math.max(4,Math.min(96,v));
    const dx=result.dx/result.width,dy=result.dy/result.height;
    return {x:clamp(50+100*dx),y:clamp(50+100*dy),ready:Math.abs(dx)<=.03&&Math.abs(dy)<=.03&&Math.abs(result.scale-1)<=.08&&result.score>=82&&evidenceReady(result)};
  }
  // Conservative, one-shot gate based on fresh observations and scene stability.
  function sceneSignature(rgba,w,h){
    const signature=new Uint8Array(16*16);
    for(let y=0;y<16;y++)for(let x=0;x<16;x++){
      const i=(Math.min(h-1,Math.floor((y+.5)*h/16))*w+Math.min(w-1,Math.floor((x+.5)*w/16)))*4;
      signature[y*16+x]=Math.round(.2126*rgba[i]+.7152*rgba[i+1]+.0722*rgba[i+2]);
    }
    return signature;
  }
  function stableScene(a,b){
    if(!a||!b||a.length!==256||b.length!==256)return false;
    let sum=0,changed=0;
    for(let i=0;i<a.length;i++){const d=Math.abs(a[i]-b[i]);sum+=d;if(d>24)changed++;}
    return sum/a.length<=8&&changed/a.length<=.08;
  }
  class AutoGate{
    constructor(now){this.deadline=now+30000;this.lastFrame=null;this.reset();this.done=false;}
    reset(){this.since=null;this.lastAt=null;this.firstScene=null;this.previousScene=null;this.count=0;}
    observe({now,frame,result,scene}){
      if(this.done)return {state:'spent',progress:0};
      if(now>=this.deadline){this.done=true;return {state:'expired',progress:0};}
      const fresh=Number.isFinite(frame)&&(this.lastFrame===null||frame>this.lastFrame);
      this.lastFrame=Number.isFinite(frame)?frame:null;
      const good=fresh&&result?.reliable&&result.score>=82&&evidenceReady(result)&&Math.abs(result.dx)/result.width<=.03&&Math.abs(result.dy)/result.height<=.03&&Math.abs(result.scale-1)<=.08&&scene?.length===256;
      if(!good){this.reset();return {state:'waiting',progress:0};}
      if(this.since===null||now<=this.lastAt||now-this.lastAt>1000||!stableScene(this.firstScene,scene)||!stableScene(this.previousScene,scene)){
        this.reset();this.since=now;this.firstScene=scene.slice();
      }
      this.previousScene=scene.slice();this.lastAt=now;this.count++;
      const progress=Math.min(1,(now-this.since)/1500,this.count/4);
      if(progress>=1){this.done=true;return {state:'fire',progress:1};}
      return {state:'holding',progress};
    }
  }
  const api={sample,alphaMap,edgeMap,distanceField,match,hint,guide,marker,sceneSignature,stableScene,AutoGate};root.SnapAlignment=api;if(typeof module!=='undefined')module.exports=api;
})(globalThis);
