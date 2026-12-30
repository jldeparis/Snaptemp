/* Multiresolution directional geometric search for local camera framing. */
(function(root){
  'use strict';
  const BINS=8,UNKNOWN=255;
  // Undirected tangent orientation from the local covariance of contour pixels.
  // Junctions and isotropic neighborhoods are deliberately left unclassified.
  function orientations(map,w,h){
    const out=new Uint8Array(w*h);out.fill(UNKNOWN);
    for(let i=0;i<map.length;i++)if(map[i]){
      const x=i%w,y=Math.floor(i/w);let n=0,sx=0,sy=0,xx=0,yy=0,xy=0;
      for(let v=Math.max(0,y-3);v<=Math.min(h-1,y+3);v++)for(let u=Math.max(0,x-3);u<=Math.min(w-1,x+3);u++)if(map[v*w+u]){
        const a=u-x,b=v-y;n++;sx+=a;sy+=b;xx+=a*a;yy+=b*b;xy+=a*b;
      }
      if(n<3)continue;
      xx-=sx*sx/n;yy-=sy*sy/n;xy-=sx*sy/n;
      if(Math.hypot(xx-yy,2*xy)<.45*(xx+yy)||xx+yy<1)continue;
      out[i]=(Math.round(.5*Math.atan2(2*xy,xx-yy)*BINS/Math.PI)+BINS)%BINS;
    }
    return out;
  }
  function sample(binary,w,h,limit=360){
    const size=Math.max(4,Math.round(Math.max(w,h)/16)),cells=new Map(),angles=orientations(binary,w,h);
    for(let i=0;i<binary.length;i++)if(binary[i]){
      const x=i%w,y=Math.floor(i/w),key=Math.floor(x/size)+','+Math.floor(y/size);
      if(!cells.has(key))cells.set(key,[]);cells.get(key).push({x,y,orientation:angles[i]});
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
  // Max-pool alpha instead of averaging: thin visible strokes survive reduction.
  function reduceAlpha(rgba,sw,sh,w,h){
    const map=new Uint8Array(w*h);
    if(!sw||!sh||!w||!h||rgba.length!==sw*sh*4)return map;
    for(let y=0;y<sh;y++){
      const row=Math.min(h-1,Math.floor(y*h/sh))*w;
      for(let x=0;x<sw;x++)if(rgba[(y*sw+x)*4+3]>=12)map[row+Math.min(w-1,Math.floor(x*w/sw))]=1;
    }
    return map;
  }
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
  // Construct directed distance fields at each resolution. Orientation mismatch
  // is a cost, not a feature count; angles are axial (modulo 180 degrees).
  function searchLevel(map,angles,w,h,factor,tolerance,reuse=null){
    const width=Math.ceil(w/factor),height=Math.ceil(h/factor),n=width*height;
    let distance,raw;
    if(reuse){distance=reuse.distance;raw=reuse.raw;}
    else{
      const all=new Uint8Array(n),bins=Array.from({length:BINS},()=>new Uint8Array(n));
      for(let i=0;i<map.length;i++)if(map[i]){
        const j=Math.floor(Math.floor(i/w)/factor)*width+Math.floor((i%w)/factor);
        all[j]=1;if(angles[i]<BINS)bins[angles[i]][j]=1;
      }
      distance=distanceField(all,width,height);raw=bins.map(b=>distanceField(b,width,height));
    }
    const radius=tolerance*3*(factor===1?1:1.55),fields=Array.from({length:BINS},()=>new Float32Array(n));
    for(let k=0;k<BINS;k++)for(let i=0;i<n;i++){
      let d=30000;
      for(let j=0;j<BINS;j++){
        const delta=Math.min(Math.abs(k-j),BINS-Math.abs(k-j));
        d=Math.min(d,raw[j][i]*factor+radius*.32*delta);
      }
      fields[k][i]=Math.max(0,1-d/radius);
    }
    const spatial=Float32Array.from(distance,d=>Math.max(0,1-d*factor/radius));
    return {width,height,factor,spatial,fields,distance,raw};
  }
  function match(points,map,w,h,allowDeformation=false,shape=false,prior=null){
    if(w<16||h<16||!points||points.length<12||map.length!==w*h)return {reliable:false,reason:'reference'};
    if(!map.some(Boolean))return {reliable:false,reason:'scene',detail:'weak'};
    const unique=[...new Map(points.filter(p=>Number.isFinite(p.x)&&Number.isFinite(p.y)&&p.x>=0&&p.x<w&&p.y>=0&&p.y<h).map(p=>[Math.round(p.y)*w+Math.round(p.x),{x:Math.min(w-1,Math.round(p.x)),y:Math.min(h-1,Math.round(p.y)),orientation:p.orientation}])).values()];
    if(unique.length<12)return {reliable:false,reason:'reference'};
    const size=Math.max(4,Math.round(Math.max(w,h)/16)),cells=new Map();
    const referenceMap=new Uint8Array(w*h);for(const p of unique)referenceMap[p.y*w+p.x]=1;
    const referenceAngles=orientations(referenceMap,w,h);
    for(const p of unique){
      if(!Number.isInteger(p.orientation)||p.orientation<0||p.orientation>=BINS&&p.orientation!==UNKNOWN)p.orientation=referenceAngles[p.y*w+p.x];
      const key=Math.floor(p.x/size)+','+Math.floor(p.y/size);if(!cells.has(key))cells.set(key,[]);cells.get(key).push(p);
    }
    if(cells.size<4)return {reliable:false,reason:'reference'};
    const groups=[...cells.values()],weighted=groups.flatMap(g=>g.map(p=>({...p,weight:1/(groups.length*g.length)})));
    // Give coherent straight portions more influence, not more votes for dense pixels.
    // Keep every occupied region represented and retain the original strict weights.
    if(shape){
      const reliability=groups.map(g=>{
        let x=0,y=0;
        for(const p of g)if(p.orientation!==UNKNOWN){const a=p.orientation*Math.PI*2/BINS;x+=Math.cos(a);y+=Math.sin(a);}
        const direction=Math.hypot(x,y)/g.length;
        const span=Math.hypot(Math.max(...g.map(p=>p.x))-Math.min(...g.map(p=>p.x)),Math.max(...g.map(p=>p.y))-Math.min(...g.map(p=>p.y)));
        return .65+.70*direction*Math.min(1,span/size);
      });
      const total=reliability.reduce((a,b)=>a+b,0);let i=0;
      groups.forEach((g,j)=>g.forEach(()=>{weighted[i++].robustWeight=reliability[j]/(total*g.length);}));
    }
    const cx=weighted.reduce((s,p)=>s+p.x*p.weight,0),cy=weighted.reduce((s,p)=>s+p.y*p.weight,0);
    const long=Math.max(w,h),strictTolerance=Math.max(2.5,long*.022),tolerance=shape?Math.max(strictTolerance,long*.045):strictTolerance,radius=tolerance*3;
    if(!distanceField(map,w,h).some(v=>v>radius*1.5))return {reliable:false,reason:'scene',detail:'dense'};
    const tracking=!!prior&&[prior.dx,prior.dy,prior.scale,prior.angle].every(Number.isFinite);
    const angles=orientations(map,w,h),fine=searchLevel(map,angles,w,h,1,tolerance),coarse=tracking?null:searchLevel(map,angles,w,h,2,tolerance);
    function offsets(level,scale,angle){
      const theta=angle*Math.PI/180,c=Math.cos(theta)*scale,s=Math.sin(theta)*scale;
      const shift=angle*BINS/180;
      return weighted.map(p=>{
        const bin=p.orientation===UNKNOWN?UNKNOWN:(Math.round(p.orientation+shift)+BINS)%BINS;
        return {x:(cx+(p.x-cx)*c-(p.y-cy)*s)/level.factor,y:(cy+(p.x-cx)*s+(p.y-cy)*c)/level.factor,weight:p.weight,robustWeight:p.robustWeight,field:bin===UNKNOWN?level.spatial:level.fields[bin]};
      });
    }
    function evaluate(level,offset,dx,dy,scale,angle,strict=false){
      let sum=0;const ox=dx/level.factor,oy=dy/level.factor,ww=level.width,hh=level.height;
      for(const p of offset){
        const x=level.factor===1?Math.round(p.x+ox):Math.floor(p.x+ox),y=level.factor===1?Math.round(p.y+oy):Math.floor(p.y+oy);
        if(x<0||x>=ww||y<0||y>=hh)continue;
        const i=y*ww+x,v=.6*level.spatial[i]+.4*p.field[i];
        // Bounded quadratic residual: small geometric discrepancies are mild,
        // unmatched points still give zero support. Strict evidence is unchanged.
        sum+=shape&&!strict?p.robustWeight*(1-(1-v)*(1-v)):p.weight*v;
      }
      return {dx,dy,scale,angle,score:Math.min(1,sum)};
    }
    const current=evaluate(fine,offsets(fine,1,0),0,0,1,0),step=Math.max(4,Math.round(long*.04)),rx=Math.max(step,Math.round(w*.23)),ry=Math.max(step,Math.round(h*.23));
    const candidates=[];
    if(!tracking)for(const scale of [.72,.82,.92,1,1.1,1.2,1.3])for(const angle of [-30,-15,0,15,30]){
      const offset=offsets(coarse,scale,angle);
      for(let y=-Math.floor(ry/step)*step;y<=ry;y+=step)for(let x=-Math.floor(rx/step)*step;x<=rx;x+=step)candidates.push(evaluate(coarse,offset,x,y,scale,angle));
    }
    candidates.sort((a,b)=>b.score-a.score);
    // Keep distinct hypotheses, including identity, to avoid a single local optimum.
    const seeds=tracking?[prior]:[{dx:0,dy:0,scale:1,angle:0}];
    for(const c of candidates){
      if(seeds.every(s=>Math.hypot(c.dx-s.dx,c.dy-s.dy)>step*1.5||Math.abs(c.scale-s.scale)>=.16||Math.abs(c.angle-s.angle)>=20))seeds.push(c);
      if(seeds.length>=12)break;
    }
    const refined=[current];let best=current;
    const visited=new Set(),half=Math.max(1,Math.floor(step/2));
    function refine(seed,spatialStep,extent,scales,rotations){
      let local=null;
      for(const ds of scales)for(const da of rotations){
        const scale=Math.round((seed.scale+ds)*1000)/1000,angle=seed.angle+da;
        if(scale<.65||scale>1.38||Math.abs(angle)>36)continue;
        const offset=offsets(fine,scale,angle);
        for(let y=-extent;y<=extent;y+=spatialStep)for(let x=-extent;x<=extent;x+=spatialStep){
          const dx=seed.dx+x,dy=seed.dy+y;if(Math.abs(dx)>rx||Math.abs(dy)>ry)continue;
          const key=[dx,dy,scale,angle].join(':');if(visited.has(key))continue;visited.add(key);
          const c=evaluate(fine,offset,dx,dy,scale,angle);
          refined.push(c);if(!local||c.score>local.score)local=c;if(c.score>best.score)best=c;
        }
      }
      return local;
    }
    for(const seed of seeds){
      const local=refine(seed,half,half,[-.04,0,.04],[-7.5,0,7.5]);
      if(local)refine(local,1,1,[-.02,0,.02],[-3.75,0,3.75]);
    }
    const separation=Math.max(5,long*.065);
    const rival=refined.filter(c=>Math.hypot(c.dx-best.dx,c.dy-best.dy)>separation||Math.abs(c.scale-best.scale)>=.17||Math.abs(c.angle-best.angle)>=24).reduce((max,c)=>Math.max(max,c.score),0);
    const margin=tracking?0:best.score-rival;
    // Independently verify spatial support in both directions. Each occupied
    // cell contributes equally, so extra dense contour regions cannot dominate.
    const livePoints=shape?sample(map,w,h):null;
    function reverseSupport(offset,dx,dy,limit){
      const projected=new Uint8Array(w*h);
      for(const p of offset){
        const x=Math.round(p.x+dx),y=Math.round(p.y+dy);
        if(x>=0&&x<w&&y>=0&&y<h)projected[y*w+x]=1;
      }
      const d=distanceField(projected,w,h),regions=new Map();
      for(const p of livePoints){
        const k=Math.floor(p.x/size)+','+Math.floor(p.y/size),r=regions.get(k)||[0,0];
        r[0]+=d[p.y*w+p.x]<=limit*3?1:0;r[1]++;regions.set(k,r);
      }
      return regions.size?[...regions.values()].reduce((v,[hit,total])=>v+hit/total,0)/regions.size:0;
    }
    function forwardSupport(offset,dx,dy,limit){
      let support=0;
      const d=fine.distance;
      for(const p of offset){
        const x=Math.round(p.x+dx),y=Math.round(p.y+dy);
        if(x>=0&&x<w&&y>=0&&y<h&&d[y*w+x]<=limit*3)support+=p.weight;
      }
      return support;
    }
    const identityOffset=offsets(fine,1,0),bestOffset=offsets(fine,best.scale,best.angle);
    const coverage=shape?Math.min(forwardSupport(bestOffset,best.dx,best.dy,tolerance),reverseSupport(bestOffset,best.dx,best.dy,tolerance)):1;
    const strictLevel=shape?searchLevel(map,angles,w,h,1,strictTolerance,fine):fine;
    const strictCurrent=shape?evaluate(strictLevel,offsets(strictLevel,1,0),0,0,1,0,true):current;
    const identityCoverage=shape?Math.min(forwardSupport(identityOffset,0,0,strictTolerance),reverseSupport(identityOffset,0,0,strictTolerance)):1;
    const reliable=best.score>=(tracking?.78:shape?.70:.56)&&(tracking||margin>=(best.score>=.86?(shape?.025:.035):.065))&&coverage>=.60;
    // Tracking is only advisory. A periodic global search must re-establish uniqueness.
    const result={method:'directional',reliable,reason:reliable?'ok':'ambiguous',score:Math.round(strictCurrent.score*100),best:Math.round(best.score*100),margin,dx:best.dx,dy:best.dy,scale:best.scale,angle:best.angle,width:w,height:h,...(shape?{coverage,displayScore:Math.round(current.score*100),autoEvidence:identityCoverage>=.82&&!tracking}: tracking?{autoEvidence:false}: {}),...(tracking?{tracking:true}: {})};
    if(!allowDeformation||best.score<.36||best.score>=.94&&!prior?.deformation?.fit)return result;
    // A bounded affine refinement can recover an elliptical image deformation
    // when an isotropic search or independent projective registration is insufficient.
    // It is advisory only, and cannot authorize automatic capture.
    function affineMatrix(scale,angle,strain,axis){
      const theta=angle*Math.PI/180,phi=axis*Math.PI/180,c=Math.cos(theta),s=Math.sin(theta),u=Math.cos(phi),v=Math.sin(phi),a=Math.exp(strain),b=1/a;
      const xx=a*u*u+b*v*v,xy=(a-b)*u*v,yy=a*v*v+b*u*u;
      return [scale*(c*xx-s*xy),scale*(c*xy-s*yy),scale*(s*xx+c*xy),scale*(s*xy+c*yy)];
    }
    function affineOffsets(level,matrix){
      const [a,b,c,d]=matrix;
      return weighted.map(p=>{
        const x=p.x-cx,y=p.y-cy,t=p.orientation*Math.PI/BINS,tx=Math.cos(t),ty=Math.sin(t);
        const bin=p.orientation===UNKNOWN?UNKNOWN:(Math.round(Math.atan2(c*tx+d*ty,a*tx+b*ty)*BINS/Math.PI)+2*BINS)%BINS;
        return {x:(cx+a*x+b*y)/level.factor,y:(cy+c*x+d*y)/level.factor,weight:p.weight,robustWeight:p.robustWeight,field:bin===UNKNOWN?level.spatial:level.fields[bin]};
      });
    }
    const affineCandidates=[];let affineBest=null;
    function evaluateAffine(seed,strain,axis,scale,angle,extent,step){
      if(strain<.06||strain>.38||scale<.65||scale>1.38||Math.abs(angle)>42)return;
      const matrix=affineMatrix(scale,angle,strain,axis),offset=affineOffsets(fine,matrix);
      for(let y=-extent;y<=extent;y+=step)for(let x=-extent;x<=extent;x+=step){
        const dx=seed.dx+x,dy=seed.dy+y;if(Math.abs(dx)>rx||Math.abs(dy)>ry)continue;
        const candidate={...evaluate(fine,offset,dx,dy,scale,angle),strain,axis,matrix};
        affineCandidates.push(candidate);if(!affineBest||candidate.score>affineBest.score)affineBest=candidate;
      }
    }
    const affineSeeds=[best,current];
    for(const c of [...refined].sort((a,b)=>b.score-a.score)){
      if(affineSeeds.every(s=>Math.hypot(c.dx-s.dx,c.dy-s.dy)>separation||Math.abs(c.scale-s.scale)>=.17||Math.abs(c.angle-s.angle)>=24))affineSeeds.push(c);
      if(affineSeeds.length>=5)break;
    }
    if(tracking){
      const f=prior.deformation?.fit;
      if(f)for(const strain of [f.strain-.04,f.strain,f.strain+.04])for(const axis of [f.axis-15,f.axis,f.axis+15])for(const da of [-3.75,0,3.75])evaluateAffine(best,strain,axis,best.scale,best.angle+da,1,1);
      else return result;
    }else for(const seed of affineSeeds)for(const strain of [.10,.20,.30])for(const axis of [0,45,90,135])for(const ds of [-.08,0,.08])for(const da of [-7.5,0,7.5])evaluateAffine(seed,strain,axis,seed.scale+ds,seed.angle+da,2,2);
    if(!affineBest)return result;
    const seed=affineBest;
    for(const ds of [-.04,0,.04])for(const da of [-3.75,0,3.75])for(const strain of [seed.strain-.04,seed.strain,seed.strain+.04])for(const axis of [seed.axis-22.5,seed.axis,seed.axis+22.5])evaluateAffine(seed,strain,axis,seed.scale+ds,seed.angle+da,1,1);
    const q=affineBest;
    let alternative=Math.max(rival,...affineCandidates.filter(c=>Math.hypot(c.dx-q.dx,c.dy-q.dy)>separation||Math.abs(c.scale-q.scale)>=.17||Math.abs(c.angle-q.angle)>=24).map(c=>c.score));
    if(q.score<.70||q.score-best.score<(shape?.035:.07)||!tracking&&q.score-alternative<(shape?.035:.06))return result;
    // Independently search the entire translation window with the winning
    // deformation, so a second copy cannot be missed by local refinement.
    const globalOffset=tracking?null:affineOffsets(coarse,q.matrix),other=[];
    if(!tracking)for(let y=-Math.floor(ry/step)*step;y<=ry;y+=step)for(let x=-Math.floor(rx/step)*step;x<=rx;x+=step){
      if(Math.hypot(x-q.dx,y-q.dy)>separation)other.push(evaluate(coarse,globalOffset,x,y,q.scale,q.angle));
    }
    const rivalSeeds=[];other.sort((a,b)=>b.score-a.score);
    for(const c of other){
      if(rivalSeeds.every(s=>Math.hypot(s.dx-c.dx,s.dy-c.dy)>step*1.5))rivalSeeds.push(c);
      if(rivalSeeds.length>=6)break;
    }
    const exactOffset=affineOffsets(fine,q.matrix);
    for(const c of rivalSeeds)for(let y=-half;y<=half;y++)for(let x=-half;x<=half;x++){
      const dx=c.dx+x,dy=c.dy+y;
      if(Math.abs(dx)>rx||Math.abs(dy)>ry||Math.hypot(dx-q.dx,dy-q.dy)<=separation)continue;
      alternative=Math.max(alternative,evaluate(fine,exactOffset,dx,dy,q.scale,q.angle).score);
    }
    if(!tracking&&q.score-alternative<(shape?.035:.06)||shape&&Math.min(forwardSupport(exactOffset,q.dx,q.dy,tolerance),reverseSupport(exactOffset,q.dx,q.dy,tolerance))<.60)return result;
    const [a,b,c,d]=q.matrix,outline=Array.from({length:49},(_,i)=>{const t=i/48*Math.PI*2;return {x:a*Math.cos(t)+b*Math.sin(t),y:c*Math.cos(t)+d*Math.sin(t)};});
    // The affine search is centered on the spatially balanced reference points;
    // express the resulting translation at the center of the displayed frame.
    const x=w/2-cx,y=h/2-cy,dx=q.dx+(a-1)*x+b*y,dy=q.dy+c*x+(d-1)*y;
    const marker={x:Math.max(4,Math.min(96,50+100*dx/w)),y:Math.max(4,Math.min(96,50+100*dy/h))};
    return {...result,deformation:{marker,outline,north:outline[36],scale:q.scale,ready:false,provisional:true,confidence:q.score,improvement:q.score-best.score,fit:{strain:q.strain,axis:q.axis}}};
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
    if(Math.abs(result.angle||0)>4)return result.angle>0?'Tournez le téléphone vers la droite':'Tournez le téléphone vers la gauche';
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
    const x=Math.abs(dx)/width>.018?Math.sign(dx):0,y=Math.abs(dy)/height>.018?Math.sign(dy):0;
    const magnitude=Math.min(1,Math.hypot(dx/width,dy/height)/.15);
    if(x||y){
      const directions={
        '1,0':['→','à droite'],'-1,0':['←','à gauche'],'0,-1':['↑','en haut'],'0,1':['↓','en bas'],
        '1,-1':['↗','en haut à droite'],'-1,-1':['↖','en haut à gauche'],'1,1':['↘','en bas à droite'],'-1,1':['↙','en bas à gauche']
      };
      const [glyph,direction]=directions[x+','+y];
      return {kind:'direction',glyph,label:'Visez '+direction,magnitude};
    }
    if(scale<.92)return {kind:'distance',glyph:'← →',label:'Rapprochez le téléphone'};
    if(scale>1.08)return {kind:'distance',glyph:'→ ←',label:'Éloignez le téléphone'};
    if(Math.abs(result.angle||0)>4)return {kind:'direction',glyph:result.angle>0?'↻':'↺',label:result.angle>0?'Tournez le téléphone vers la droite':'Tournez le téléphone vers la gauche'};
    if(score>=75)return {kind:'close',glyph:'◎',label:'Cadrage proche'};
    if(result.displayScore>=75)return {kind:'close',glyph:'◎',label:'Contours proches, restez stable'};
    return {kind:'unknown',glyph:'',label:'Contours différents de la référence'};
  }
  // Coordinates use the actual displayed camera frame and the measured image offset.
  function evidenceReady(result){return result?.autoEvidence!==false&&(result?.method==='perspective'?Number.isFinite(result.confidence)&&result.confidence>=.72:Number.isFinite(result?.margin)&&result.margin>=.065);}
  function rollReady(result){return result?.method!=='directional'||Number.isFinite(result.angle)&&Math.abs(result.angle)<=4;}
  function marker(result){
    if(!result?.reliable||![result.dx,result.dy,result.width,result.height,result.scale,result.score].every(Number.isFinite)||result.width<=0||result.height<=0)return null;
    const clamp=v=>Math.max(4,Math.min(96,v));
    const dx=result.dx/result.width,dy=result.dy/result.height;
    return {x:clamp(50+100*dx),y:clamp(50+100*dy),ready:Math.abs(dx)<=.03&&Math.abs(dy)<=.03&&Math.abs(result.scale-1)<=.08&&result.score>=82&&rollReady(result)&&evidenceReady(result)};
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
      const good=fresh&&result?.reliable&&result.score>=82&&rollReady(result)&&evidenceReady(result)&&Math.abs(result.dx)/result.width<=.03&&Math.abs(result.dy)/result.height<=.03&&Math.abs(result.scale-1)<=.08&&scene?.length===256;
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
  const api={sample,alphaMap,reduceAlpha,edgeMap,distanceField,match,hint,guide,marker,sceneSignature,stableScene,AutoGate,orientations};root.SnapAlignment=api;if(typeof module!=='undefined')module.exports=api;
})(globalThis);
