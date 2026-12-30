/* Local planar image registration. A homography is not a calibrated metric 6-DoF pose. */
(function(root){
  'use strict';
  function gray(rgba,w,h){
    const l=new Float32Array(w*h),valid=new Uint8Array(w*h);
    for(let i=0;i<l.length;i++){const j=i*4;l[i]=.2126*rgba[j]+.7152*rgba[j+1]+.0722*rgba[j+2];valid[i]=rgba[j+3]>230?1:0;}
    return {l,valid,w,h};
  }
  function patch(im,x,y,angle,scale){
    const {w,h,l,valid}=im,s=Math.sin(angle)*scale,c=Math.cos(angle)*scale,a=new Float32Array(49);let k=0,sum=0,sq=0;
    for(let v=-3;v<=3;v++)for(let u=-3;u<=3;u++){
      const xx=x+1.6*(u*c-v*s),yy=y+1.6*(u*s+v*c),ix=Math.floor(xx),iy=Math.floor(yy);
      if(ix<0||iy<0||ix+1>=w||iy+1>=h)return null;
      const i=iy*w+ix;if(!valid[i]||!valid[i+1]||!valid[i+w]||!valid[i+w+1])return null;
      const f=xx-ix,g=yy-iy,z=(1-g)*((1-f)*l[i]+f*l[i+1])+g*((1-f)*l[i+w]+f*l[i+w+1]);
      a[k++]=z;sum+=z;sq+=z*z;
    }
    const mean=sum/49,std=Math.sqrt(Math.max(0,sq/49-mean*mean));if(std<12)return null;
    for(let i=0;i<49;i++)a[i]=(a[i]-mean)/std;
    return a;
  }
  function describe(rgba,w,h,variants=false){
    if(w<32||h<32||rgba.length!==w*h*4)return [];
    const im=gray(rgba,w,h),{l,valid}=im,gx=new Float32Array(w*h),gy=new Float32Array(w*h),r=new Float32Array(w*h);
    for(let y=1;y<h-1;y++)for(let x=1;x<w-1;x++){const i=y*w+x;gx[i]=(l[i+1]-l[i-1])*.5;gy[i]=(l[i+w]-l[i-w])*.5;}
    for(let y=10;y<h-10;y++)for(let x=10;x<w-10;x++){
      const i=y*w+x;if(!valid[i])continue;let a=0,b=0,c=0;
      for(let v=-2;v<=2;v++)for(let u=-2;u<=2;u++){const j=i+v*w+u,X=gx[j],Y=gy[j];a+=X*X;b+=X*Y;c+=Y*Y;}
      r[i]=a*c-b*b-.055*(a+c)**2;
    }
    const candidates=[];
    for(let y=10;y<h-10;y++)for(let x=10;x<w-10;x++){const i=y*w+x,z=r[i];if(z<1e6)continue;let peak=true;for(let v=-1;v<=1&&peak;v++)for(let u=-1;u<=1;u++)if((u||v)&&r[i+v*w+u]>z){peak=false;break;}if(peak)candidates.push({x,y,z});}
    candidates.sort((a,b)=>b.z-a.z);const features=[];
    for(const p of candidates){
      if(features.some(q=>Math.hypot(p.x-q.x,p.y-q.y)<7))continue;
      const primary=patch(im,p.x,p.y,0,1);if(!primary)continue;
      const descriptors=[primary];
      if(variants)for(const deg of [-30,-15,0,15,30])for(const scale of [.8,1,1.25]){
        if(!deg&&scale===1)continue;const d=patch(im,p.x,p.y,deg*Math.PI/180,scale);if(d)descriptors.push(d);
      }
      features.push({x:p.x,y:p.y,descriptors});if(features.length>=100)break;
    }
    return features;
  }
  function match(a,b){
    const pairs=[],reverse=new Array(b.length).fill(null);
    for(let i=0;i<a.length;i++){
      let best=Infinity,second=Infinity,jbest=-1;
      for(let j=0;j<b.length;j++){
        let distance=Infinity;const q=b[j].descriptors[0];
        for(const p of a[i].descriptors){let d=0;for(let k=0;k<49;k++)d+=(p[k]-q[k])**2;if(d<distance)distance=d;}
        if(!reverse[j]||distance<reverse[j].d)reverse[j]={i,d:distance};
        if(distance<best){second=best;best=distance;jbest=j;}else if(distance<second)second=distance;
      }
      if(jbest>=0&&best<49*.72&&best<.78*second)pairs.push({i,j:jbest,d:best});
    }
    return pairs.filter(p=>reverse[p.j]?.i===p.i).map(p=>({x:a[p.i].x,y:a[p.i].y,u:b[p.j].x,v:b[p.j].y,d:p.d})).sort((a,b)=>a.d-b.d);
  }
  function solve(A,b){
    const n=b.length,M=A.map((row,i)=>[...row,b[i]]);
    for(let i=0;i<n;i++){
      let k=i;for(let j=i+1;j<n;j++)if(Math.abs(M[j][i])>Math.abs(M[k][i]))k=j;
      [M[i],M[k]]=[M[k],M[i]];const q=M[i][i];if(Math.abs(q)<1e-10)return null;
      for(let j=i;j<=n;j++)M[i][j]/=q;
      for(let j=0;j<n;j++)if(j!==i){const z=M[j][i];for(let k=i;k<=n;k++)M[j][k]-=z*M[i][k];}
    }
    return M.map(row=>row[n]);
  }
  // Coordinates are normalized around the frame center by the longest side.
  function fit(pairs,w,h){
    const n=Math.max(w,h),rows=[],rhs=[];
    for(const p of pairs){
      const x=(p.x-w/2)/n,y=(p.y-h/2)/n,u=(p.u-w/2)/n,v=(p.v-h/2)/n;
      rows.push([x,y,1,0,0,0,-u*x,-u*y],[0,0,0,x,y,1,-v*x,-v*y]);rhs.push(u,v);
    }
    const A=Array.from({length:8},()=>Array(8).fill(0)),b=Array(8).fill(0);
    for(let k=0;k<rows.length;k++)for(let i=0;i<8;i++){b[i]+=rows[k][i]*rhs[k];for(let j=0;j<8;j++)A[i][j]+=rows[k][i]*rows[k][j];}
    const H=solve(A,b);return H?.every(Number.isFinite)?H:null;
  }
  function project(H,x,y){
    const d=1+H[6]*x+H[7]*y;if(d<.3||!Number.isFinite(d))return null;
    return {x:(H[0]*x+H[1]*y+H[2])/d,y:(H[3]*x+H[4]*y+H[5])/d};
  }
  function valid(H,w,h){
    if(!H)return false;
    const n=Math.max(w,h),a=w/(2*n),b=h/(2*n),p=[[-a,-b],[a,-b],[a,b],[-a,b]].map(([x,y])=>project(H,x,y));
    if(p.some(z=>!z||Math.abs(z.x)>1.5||Math.abs(z.y)>1.5))return false;
    const cross=(a,b,c)=>(b.x-a.x)*(c.y-b.y)-(b.y-a.y)*(c.x-b.x);
    return p.every((q,i)=>cross(q,p[(i+1)%4],p[(i+2)%4])>.015);
  }
  function inliers(H,m,w,h){
    const n=Math.max(w,h);
    return m.map(p=>{const q=project(H,(p.x-w/2)/n,(p.y-h/2)/n);return {p,e:q?Math.hypot(q.x*n+w/2-p.u,q.y*n+h/2-p.v):Infinity};}).filter(v=>v.e<=2.8);
  }
  function spread(p,w,h){
    const xs=p.map(q=>q.x),ys=p.map(q=>q.y),mx=xs.reduce((a,b)=>a+b,0)/p.length,my=ys.reduce((a,b)=>a+b,0)/p.length;
    let xx=0,yy=0,xy=0;for(const q of p){const x=(q.x-mx)/w,y=(q.y-my)/h;xx+=x*x;yy+=y*y;xy+=x*y;}
    return Math.max(...xs)-Math.min(...xs)>w*.28&&Math.max(...ys)-Math.min(...ys)>h*.28&&(xx*yy-xy*xy)/(p.length*p.length)>.00008;
  }
  function estimate(m,w,h){
    if(m.length<8)return null;
    let seed=84621,best=[],sum=Infinity,H=null;
    const random=n=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return Math.floor(seed/4294967296*n);};
    for(let iteration=0;iteration<480;iteration++){
      const idx=new Set();while(idx.size<4)idx.add(random(m.length));
      const candidate=fit([...idx].map(i=>m[i]),w,h);if(!valid(candidate,w,h))continue;
      const v=inliers(candidate,m,w,h),err=v.reduce((s,p)=>s+p.e,0);
      if(v.length>best.length||v.length===best.length&&err<sum){best=v;sum=err;H=candidate;}
    }
    if(!H||best.length<8||best.length/m.length<.55)return null;
    H=fit(best.map(v=>v.p),w,h);if(!valid(H,w,h))return null;
    best=inliers(H,m,w,h);
    if(best.length<8||best.length/m.length<.55||!spread(best.map(v=>v.p),w,h)||!spread(best.map(({p})=>({x:p.u,y:p.v})),w,h))return null;
    const rms=Math.sqrt(best.reduce((s,v)=>s+v.e*v.e,0)/best.length);if(rms>2.1)return null;
    return {H,inliers:best.length,total:m.length,rms,width:w,height:h};
  }
  function disk(pose){
    if(!pose||!valid(pose.H,pose.width,pose.height))return null;
    const {H,width:w,height:h}=pose,n=Math.max(w,h),center=project(H,0,0),radius=.42*Math.min(w,h)/n;
    // Show the actual projected large circle at a smaller visual scale, centered on its projected origin.
    const outline=[],samples=48;
    for(let i=0;i<=samples;i++){const a=i/samples*Math.PI*2,q=project(H,radius*Math.cos(a),radius*Math.sin(a));if(!q)return null;outline.push({x:(q.x-center.x)/radius,y:(q.y-center.y)/radius});}
    const north=outline[samples*3/4];if(outline.some(q=>Math.hypot(q.x,q.y)>2.6))return null;const marker={x:50+100*center.x*n/w,y:50+100*center.y*n/h};
    if(marker.x<0||marker.x>100||marker.y<0||marker.y>100)return null;
    let maxError=0;for(let i=0;i<samples;i++){const a=i/samples*Math.PI*2;maxError=Math.max(maxError,Math.hypot(outline[i].x-Math.cos(a),outline[i].y-Math.sin(a)));}
    const scale=outline.slice(0,samples).reduce((s,q)=>s+Math.hypot(q.x,q.y),0)/samples;
    return {marker,outline,north,scale,maxError,ready:Math.abs(marker.x-50)<=3&&Math.abs(marker.y-50)<=3&&maxError<=.10};
  }
  // Independent spatial verification: one equally weighted textured patch per cell.
  // The number of corners and contour pixels is not part of this score.
  function evidence(rgba,w,h){
    const im=gray(rgba,w,h),cells=[];
    for(let cy=0;cy<8;cy++)for(let cx=0;cx<8;cx++){
      const candidates=[[.5,.5],[.25,.25],[.75,.25],[.25,.75],[.75,.75]];
      for(const [u,v] of candidates){
        const x=(cx+u)*w/8,y=(cy+v)*h/8,a=patch(im,x,y,0,1);
        if(a){cells.push({x,y,a});break;}
      }
    }
    return {w,h,cells};
  }
  function bilinear(im,x,y){
    const ix=Math.floor(x),iy=Math.floor(y),{w,h,l,valid}=im;
    if(ix<0||iy<0||ix+1>=w||iy+1>=h)return null;
    const i=iy*w+ix;if(!valid[i]||!valid[i+1]||!valid[i+w]||!valid[i+w+1])return null;
    const f=x-ix,g=y-iy;return (1-g)*((1-f)*l[i]+f*l[i+1])+g*((1-f)*l[i+w]+f*l[i+w+1]);
  }
  function verify(model,rgba,pose){
    if(!model||!pose||model.w!==pose.width||model.h!==pose.height||model.cells.length<6)return null;
    const {w,h,cells}=model,n=Math.max(w,h),im=gray(rgba,w,h),H=pose.H;
    if(!valid(H,w,h))return null;
    let appearance=0,coverage=0,displacement=0;
    for(const cell of cells){
      const center=project(H,(cell.x-w/2)/n,(cell.y-h/2)/n);
      displacement+=center?((center.x*n+w/2-cell.x)/w)**2+((center.y*n+h/2-cell.y)/h)**2:1;
      const b=[];let invalid=false;
      for(let v=-3;v<=3&&!invalid;v++)for(let u=-3;u<=3;u++){
        const q=project(H,(cell.x+1.6*u-w/2)/n,(cell.y+1.6*v-h/2)/n);
        const z=q?bilinear(im,q.x*n+w/2,q.y*n+h/2):null;
        if(z===null){invalid=true;break;}b.push(z);
      }
      if(invalid)continue;
      const mean=b.reduce((s,z)=>s+z,0)/49,std=Math.sqrt(b.reduce((s,z)=>s+(z-mean)**2,0)/49);
      if(std<8)continue;
      let corr=0;for(let i=0;i<49;i++)corr+=cell.a[i]*(b[i]-mean)/std;
      corr=Math.max(0,Math.min(1,corr/49));appearance+=corr;if(corr>=.7)coverage++;
    }
    appearance/=cells.length;coverage/=cells.length;
    const error=Math.sqrt(displacement/cells.length),confidence=.7*appearance+.3*coverage;
    const score=Math.round(100*appearance*Math.exp(-((error/.12)**2)));
    return {appearance,coverage,error,confidence,score,reliable:confidence>=.72&&coverage>=.55};
  }
  const api={describe,match,fit,project,estimate,disk,evidence,verify};root.SnapPerspective=api;if(typeof module!=='undefined')module.exports=api;
})(globalThis);
