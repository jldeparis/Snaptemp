/* Frame-to-anchor sparse optical flow for a segmented silhouette. No network or model dependency. */
(function(root){
  'use strict';
  function gray(rgba,sw,sh,w,h){
    const out=new Uint8Array(w*h);
    for(let y=0;y<h;y++)for(let x=0;x<w;x++){
      const u=Math.max(0,Math.min(sw-1,(x+.5)*sw/w-.5)),v=Math.max(0,Math.min(sh-1,(y+.5)*sh/h-.5));
      const ix=Math.floor(u),iy=Math.floor(v),fx=u-ix,fy=v-iy;
      const i=4*(iy*sw+ix),j=4*(iy*sw+Math.min(sw-1,ix+1)),k=4*(Math.min(sh-1,iy+1)*sw+ix),l=4*(Math.min(sh-1,iy+1)*sw+Math.min(sw-1,ix+1));
      const lum=p=>(77*rgba[p]+150*rgba[p+1]+29*rgba[p+2])/256;
      out[y*w+x]=Math.round((1-fy)*((1-fx)*lum(i)+fx*lum(j))+fy*((1-fx)*lum(k)+fx*lum(l)));
    }
    return out;
  }
  const identity=()=>[1,0,0,1,0,0];
  const apply=(m,x,y)=>[m[0]*x+m[2]*y+m[4],m[1]*x+m[3]*y+m[5]];
  function getPatch(im,w,h,x,y){
    if(x<3||y<3||x>=w-3||y>=h-3)return null;
    const values=[];let sum=0,sq=0;
    for(let v=-2;v<=2;v++)for(let u=-2;u<=2;u++){const p=im[(y+v)*w+x+u];values.push(p);sum+=p;sq+=p*p;}
    const mean=sum/25,norm=Math.sqrt(sq-sum*sum/25);
    if(norm<45)return null;
    return values.map(p=>(p-mean)/norm);
  }
  function seed(im,map,w,h){
    if(im.length!==w*h||map.length!==w*h||w<24||h<24)return null;
    const cells=new Map(),near=new Uint8Array(w*h);
    // Select corners near the segmented boundary, not the changing interior.
    for(let i=0;i<map.length;i++)if(map[i]){
      const x=i%w,y=Math.floor(i/w);
      for(let v=Math.max(4,y-5);v<=Math.min(h-5,y+5);v++)for(let u=Math.max(4,x-5);u<=Math.min(w-5,x+5);u++)near[v*w+u]=1;
    }
    const size=Math.max(7,Math.round(Math.max(w,h)/12));
    for(let y=4;y<h-4;y++)for(let x=4;x<w-4;x++){
      if(!near[y*w+x])continue;
      let xx=0,yy=0,xy=0;
      for(let v=-2;v<=2;v++)for(let u=-2;u<=2;u++){const i=(y+v)*w+x+u,gx=im[i+1]-im[i-1],gy=im[i+w]-im[i-w];xx+=gx*gx;yy+=gy*gy;xy+=gx*gy;}
      const strength=(xx+yy-Math.hypot(xx-yy,2*xy))/2;
      if(strength<1500)continue;
      const key=Math.floor(x/size)+','+Math.floor(y/size),old=cells.get(key);
      if(!old||strength>old.strength){const patch=getPatch(im,w,h,x,y);if(patch)cells.set(key,{x,y,strength,patch,key});}
    }
    const points=[...cells.values()].sort((a,b)=>b.strength-a.strength).slice(0,64);
    if(points.length<8)return null;
    return {points,w,h,im,span:span(points)};
  }
  function span(p){
    return [Math.max(...p.map(v=>v.x))-Math.min(...p.map(v=>v.x)),Math.max(...p.map(v=>v.y))-Math.min(...p.map(v=>v.y))];
  }
  function correlation(im,w,h,x,y,p){
    if(x<3||y<3||x>=w-3||y>=h-3)return -1;
    let sum=0,sq=0,dot=0,j=0;
    for(let v=-2;v<=2;v++)for(let u=-2;u<=2;u++){const q=im[(y+v)*w+x+u];sum+=q;sq+=q*q;dot+=q*p[j++];}
    const norm=Math.sqrt(Math.max(0,sq-sum*sum/25));
    return norm>=45?dot/norm:-1;
  }
  function locate(im,w,h,patch,x,y,radius){
    x=Math.round(x);y=Math.round(y);let best=null;
    const scores=[];
    for(let v=-radius;v<=radius;v++)for(let u=-radius;u<=radius;u++){
      const qx=x+u,qy=y+v,s=correlation(im,w,h,qx,qy,patch);
      if(s>=.60){const q={x:qx,y:qy,s};scores.push(q);if(!best||s>best.s)best=q;}
    }
    if(!best||best.s<.76)return null;
    let rival=-1;for(const q of scores)if(Math.hypot(q.x-best.x,q.y-best.y)>2.5)rival=Math.max(rival,q.s);
    if(best.s-rival<.055)return null;
    return best;
  }
  function solve3(matrix,rhs){
    const a=matrix.map((row,i)=>[...row,rhs[i]]);
    for(let i=0;i<3;i++){
      let k=i;for(let j=i+1;j<3;j++)if(Math.abs(a[j][i])>Math.abs(a[k][i]))k=j;
      [a[i],a[k]]=[a[k],a[i]];const q=a[i][i];if(Math.abs(q)<1e-8)return null;
      for(let j=i;j<4;j++)a[i][j]/=q;
      for(let v=0;v<3;v++)if(v!==i){const f=a[v][i];for(let j=i;j<4;j++)a[v][j]-=f*a[i][j];}
    }
    return a.map(row=>row[3]);
  }
  function fit(p,w,h){
    const n=Math.max(w,h),m=Array.from({length:3},()=>[0,0,0]),rx=[0,0,0],ry=[0,0,0];
    for(const q of p){const row=[(q.x-w/2)/n,(q.y-h/2)/n,1];for(let i=0;i<3;i++){rx[i]+=row[i]*(q.u-w/2)/n;ry[i]+=row[i]*(q.v-h/2)/n;for(let j=0;j<3;j++)m[i][j]+=row[i]*row[j];}}
    const x=solve3(m,rx),y=solve3(m,ry);if(!x||!y)return null;
    return [x[0],y[0],x[1],y[1],x[2]*n+w/2-x[0]*w/2-x[1]*h/2,y[2]*n+h/2-y[0]*w/2-y[1]*h/2];
  }
  function valid(m,w,h){
    if(!m||!m.every(Number.isFinite))return false;
    const [a,b,c,d]=m,det=a*d-b*c,sx=Math.hypot(a,b),sy=Math.hypot(c,d);
    const center=apply(m,w/2,h/2);
    return det>.45&&det<2.1&&sx>.65&&sx<1.5&&sy>.65&&sy<1.5&&Math.abs(a*c+b*d)/(sx*sy)<.4&&Math.abs(center[0]-w/2)<w*.32&&Math.abs(center[1]-h/2)<h*.32;
  }
  function inliers(p,m){return p.filter(q=>{const [u,v]=apply(m,q.x,q.y);return Math.hypot(q.u-u,q.v-v)<=2;});}
  function track(anchor,current,prior=null){
    if(!anchor||current.length!==anchor.w*anchor.h)return {valid:false,reason:'anchor'};
    const {w,h,points,im}=anchor,m=prior||identity(),radius=prior?6:15,pairs=[];
    for(const p of points){
      const [x,y]=apply(m,p.x,p.y),q=locate(current,w,h,p.patch,x,y,radius);
      if(!q)continue;
      const backPatch=getPatch(current,w,h,q.x,q.y);
      const back=backPatch&&locate(im,w,h,backPatch,p.x,p.y,4);
      if(!back||Math.hypot(back.x-p.x,back.y-p.y)>1.5)continue;
      pairs.push({x:p.x,y:p.y,u:q.x,v:q.y,s:q.s});
    }
    if(pairs.length<8)return {valid:false,reason:'matches',matches:pairs.length};
    let best=[],random=7;
    const pick=()=>{random=(Math.imul(random,1664525)+1013904223)>>>0;return random%pairs.length;};
    for(let i=0;i<128;i++){
      const a=pick(),b=pick(),c=pick();if(a===b||a===c||b===c)continue;
      const sample=[pairs[a],pairs[b],pairs[c]],area=Math.abs((sample[1].x-sample[0].x)*(sample[2].y-sample[0].y)-(sample[1].y-sample[0].y)*(sample[2].x-sample[0].x));
      if(area<40)continue;
      const q=fit(sample,w,h);if(!valid(q,w,h))continue;
      const good=inliers(pairs,q);if(good.length>best.length)best=good;
    }
    if(best.length<8||best.length/pairs.length<.65||best.length/points.length<.45)return {valid:false,reason:'consensus',matches:pairs.length,inliers:best.length};
    let transform=fit(best,w,h);if(!valid(transform,w,h))return {valid:false,reason:'geometry'};
    best=inliers(pairs,transform);
    const coverage=span(best),ref=anchor.span;
    if(best.length<8||best.length/points.length<.45||coverage[0]<Math.max(10,ref[0]*.5)||coverage[1]<Math.max(10,ref[1]*.5))return {valid:false,reason:'coverage'};
    transform=fit(best,w,h);if(!valid(transform,w,h))return {valid:false,reason:'geometry'};
    const error=Math.sqrt(best.reduce((s,q)=>{const [u,v]=apply(transform,q.x,q.y);return s+(u-q.u)**2+(v-q.v)**2;},0)/best.length);
    return {valid:error<=1.5,reason:error<=1.5?'ok':'residual',transform,error,inliers:best.length,matches:pairs.length,confidence:best.length/points.length};
  }
  const api={gray,seed,track,apply};root.SnapFlow=api;if(typeof module!=='undefined')module.exports=api;
})(globalThis);
