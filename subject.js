/* Local, seeded foreground segmentation and mask-aware photo compositing. */
(function(root){
  'use strict';
  const styles={none:'Aucun',blur:'Flou de fond',mono:'Fond noir et blanc',dark:'Fond sombre',solid:'Fond couleur',studio:'Fond studio',image:'Image de fond',transparent:'Détourage PNG'};
  const clamp=(v,lo,hi)=>Math.max(lo,Math.min(hi,v));
  const finite=(v,f)=>Number.isFinite(+v)?+v:f;
  function normalize(config={}){
    const seeds=Array.isArray(config.seeds)?config.seeds.filter(p=>p&&Number.isFinite(p.x)&&Number.isFinite(p.y)&&['fg','bg'].includes(p.kind)).slice(-240).map(p=>({x:clamp(p.x,0,1),y:clamp(p.y,0,1),kind:p.kind})):[];
    return {style:Object.hasOwn(styles,config.style)?config.style:'none',strength:clamp(finite(config.strength,100),0,100),color:/^#[0-9a-f]{6}$/i.test(config.color||'')?config.color:'#273b74',seeds};
  }
  function active(c){return c.style!=='none'&&(c.style==='transparent'||c.strength>0)&&c.seeds.some(p=>p.kind==='fg');}
  function validate(data,w,h){if(!Number.isInteger(w)||!Number.isInteger(h)||w<1||h<1||data.length!==w*h*4)throw new RangeError('Invalid image dimensions');}
  class Heap{
    constructor(){this.ids=[];this.values=[];}
    push(id,value){let i=this.ids.length;this.ids.push(id);this.values.push(value);while(i>0){const parent=(i-1)>>1;if(this.values[parent]<=value)break;this.ids[i]=this.ids[parent];this.values[i]=this.values[parent];i=parent;}this.ids[i]=id;this.values[i]=value;}
    pop(){const id=this.ids[0],value=this.values[0],lastId=this.ids.pop(),last=this.values.pop(),n=this.ids.length;if(n){let i=0;while(i*2+1<n){let child=i*2+1;if(child+1<n&&this.values[child+1]<this.values[child])child++;if(this.values[child]>=last)break;this.ids[i]=this.ids[child];this.values[i]=this.values[child];i=child;}this.ids[i]=lastId;this.values[i]=last;}return [id,value];}
    get length(){return this.ids.length;}
  }
  function seedLabels(w,h,seeds){
    const labels=new Uint8Array(w*h),radius=Math.max(1,Math.round(Math.min(w,h)*.014));
    for(const p of seeds){const x=Math.round(p.x*(w-1)),y=Math.round(p.y*(h-1)),v=p.kind==='fg'?1:2;for(let dy=-radius;dy<=radius;dy++)for(let dx=-radius;dx<=radius;dx++){if(dx*dx+dy*dy>radius*radius||x+dx<0||x+dx>=w||y+dy<0||y+dy>=h)continue;labels[(y+dy)*w+x+dx]=v;}}
    if(!labels.includes(2)){for(let y=0;y<h;y++)for(let x=0;x<w;x++)if((x===0||x===w-1||y===0||y===h-1)&&!labels[y*w+x])labels[y*w+x]=2;}
    return labels;
  }
  function modelPenalty(data,labels,kind){
    const ids=[];for(let i=0;i<labels.length;i++)if(labels[i]===kind)ids.push(i);
    const samples=[],step=Math.max(1,Math.ceil(ids.length/24));for(let i=0;i<ids.length;i+=step){const j=ids[i]*4;samples.push([data[j],data[j+1],data[j+2]]);}
    const costs=new Float32Array(labels.length);
    for(let i=0;i<costs.length;i++){const j=i*4;let best=765;for(const color of samples){const d=Math.abs(data[j]-color[0])+Math.abs(data[j+1]-color[1])+Math.abs(data[j+2]-color[2]);if(d<best)best=d;}costs[i]=best/3;}
    return costs;
  }
  function geodesic(data,w,h,labels,kind){
    const n=w*h,cost=modelPenalty(data,labels,kind),dist=new Float64Array(n);dist.fill(Infinity);const heap=new Heap();
    for(let i=0;i<n;i++)if(labels[i]===kind){dist[i]=0;heap.push(i,0);}
    const relax=(from,to,d)=>{if(labels[to]&&labels[to]!==kind)return;const a=from*4,b=to*4,edge=(Math.abs(data[a]-data[b])+Math.abs(data[a+1]-data[b+1])+Math.abs(data[a+2]-data[b+2]))/3;const v=d+1+.48*edge+.055*cost[to];if(v<dist[to]){dist[to]=v;heap.push(to,v);}};
    while(heap.length){const [i,d]=heap.pop();if(d!==dist[i])continue;const x=i%w,y=Math.floor(i/w);if(x>0)relax(i,i-1,d);if(x+1<w)relax(i,i+1,d);if(y>0)relax(i,i-w,d);if(y+1<h)relax(i,i+w,d);}
    return dist;
  }
  function segment(data,w,h,config){
    validate(data,w,h);const c=normalize(config);if(!c.seeds.some(p=>p.kind==='fg'))return null;
    const labels=seedLabels(w,h,c.seeds);if(!labels.includes(1))return null;
    if(!labels.includes(2))return {width:w,height:h,data:new Uint8ClampedArray(w*h).fill(255)};
    const fg=geodesic(data,w,h,labels,1),bg=geodesic(data,w,h,labels,2),mask=new Uint8ClampedArray(w*h);
    for(let i=0;i<mask.length;i++){if(labels[i]){mask[i]=labels[i]===1?255:0;continue;}if(!Number.isFinite(fg[i])){mask[i]=0;continue;}if(!Number.isFinite(bg[i])){mask[i]=255;continue;}const score=(bg[i]-fg[i])/(bg[i]+fg[i]+1),v=clamp((score+.12)/.24,0,1);mask[i]=255*v*v*(3-2*v);}
    return {width:w,height:h,data:mask};
  }
  /* Estimate an initial foreground from color contrast against the image border and a center prior. */
  function autoSeeds(data,w,h){
    validate(data,w,h);
    const points=[[.03,.03],[.5,.03],[.97,.03],[.03,.5],[.97,.5],[.03,.97],[.5,.97],[.97,.97]];
    const border=points.map(([x,y])=>{const i=(Math.round(y*(h-1))*w+Math.round(x*(w-1)))*4;return [data[i],data[i+1],data[i+2]];});
    const step=Math.max(1,Math.floor(Math.min(w,h)/35));let bx=Math.round((w-1)/2),by=Math.round((h-1)/2),best=-Infinity;
    for(let y=Math.floor(h*.16);y<=Math.min(h-1,Math.ceil(h*.84));y+=step)for(let x=Math.floor(w*.16);x<=Math.min(w-1,Math.ceil(w*.84));x+=step){
      const i=(y*w+x)*4;let contrast=765;for(const c of border)contrast=Math.min(contrast,Math.abs(data[i]-c[0])+Math.abs(data[i+1]-c[1])+Math.abs(data[i+2]-c[2]));
      const dx=x/Math.max(1,w-1)-.5,dy=y/Math.max(1,h-1)-.5,score=contrast-280*(dx*dx+dy*dy);
      if(score>best){best=score;bx=x;by=y;}
    }
    const seeds=[{x:bx/Math.max(1,w-1),y:by/Math.max(1,h-1),kind:'fg'}],i=(by*w+bx)*4;
    for(const [dx,dy] of [[-.08,0],[.08,0],[0,-.08],[0,.08]]){
      const x=clamp(bx+Math.round(dx*w),0,w-1),y=clamp(by+Math.round(dy*h),0,h-1),j=(y*w+x)*4;
      if(Math.abs(data[i]-data[j])+Math.abs(data[i+1]-data[j+1])+Math.abs(data[i+2]-data[j+2])<65)seeds.push({x:x/Math.max(1,w-1),y:y/Math.max(1,h-1),kind:'fg'});
    }
    return [...seeds,...points.map(([x,y])=>({x,y,kind:'bg'}))];
  }
  /* Resize tracking frames without duplicating full-resolution GIF frames. */
  function resize(data,w,h,maxEdge=192){
    validate(data,w,h);const scale=Math.min(1,maxEdge/Math.max(w,h)),width=Math.max(1,Math.round(w*scale)),height=Math.max(1,Math.round(h*scale)),out=new Uint8ClampedArray(width*height*4);
    for(let y=0;y<height;y++)for(let x=0;x<width;x++){const i=(Math.min(h-1,Math.floor((y+.5)*h/height))*w+Math.min(w-1,Math.floor((x+.5)*w/width)))*4;out.set(data.subarray(i,i+4),(y*width+x)*4);}
    return {width,height,data:out};
  }
  function limitSeeds(seeds){
    const select=(kind,max)=>{const a=seeds.filter(s=>s.kind===kind);if(a.length<=max)return a;return Array.from({length:max},(_,i)=>a[Math.round(i*(a.length-1)/(max-1))]);};
    return [...select('fg',32),...select('bg',16)];
  }
  /* Local patch matching follows the user marks from one frame to the next. */
  function trackStep(previous,next,w,h,config){
    validate(previous,w,h);validate(next,w,h);
    const cfg=normalize(config),seeds=limitSeeds(cfg.seeds),search=Math.max(2,Math.min(14,Math.round(Math.min(w,h)*.085))),radius=Math.max(1,Math.round(Math.min(w,h)*.013));
    const at=(x,y)=>(clamp(y,0,h-1)*w+clamp(x,0,w-1))*4;
    const tracked=seeds.map(seed=>{
      const x=Math.round(seed.x*(w-1)),y=Math.round(seed.y*(h-1));let best=Infinity,bx=x,by=y;
      for(let oy=-search;oy<=search;oy++)for(let ox=-search;ox<=search;ox++){
        const tx=x+ox,ty=y+oy;if(tx<0||tx>=w||ty<0||ty>=h)continue;
        let score=(Math.abs(ox)+Math.abs(oy))*2;
        for(let dy=-radius;dy<=radius;dy++)for(let dx=-radius;dx<=radius;dx++){
          const a=at(x+dx,y+dy),b=at(tx+dx,ty+dy);score+=Math.abs(previous[a]-next[b])+Math.abs(previous[a+1]-next[b+1])+Math.abs(previous[a+2]-next[b+2]);if(score>best)break;
        }
        if(score<best){best=score;bx=tx;by=ty;}
      }
      return {x:bx/Math.max(1,w-1),y:by/Math.max(1,h-1),kind:seed.kind};
    });
    return {seeds:tracked,mask:segment(next,w,h,{...cfg,seeds:tracked})};
  }
  function coordinates(x,y,w,h,mw,mh){
    const sx=w===1?0:x*(mw-1)/(w-1),sy=h===1?0:y*(mh-1)/(h-1),x0=Math.floor(sx),y0=Math.floor(sy),x1=Math.min(mw-1,x0+1),y1=Math.min(mh-1,y0+1);
    return [y0*mw+x0,y0*mw+x1,y1*mw+x0,y1*mw+x1,sx-x0,sy-y0];
  }
  function sample(data,c,stride=1,channel=0){const [p,q,r,s,dx,dy]=c;const a=data[p*stride+channel]*(1-dx)+data[q*stride+channel]*dx,b=data[r*stride+channel]*(1-dx)+data[s*stride+channel]*dx;return a*(1-dy)+b*dy;}
  /* Weighted background blur avoids pulling colors from the protected subject into the background. */
  function blurSmall(data,w,h,mask,radius){
    const mw=mask.width,mh=mask.height,small=new Float32Array(mw*mh*4),tmp=new Float32Array(small.length),out=new Uint8ClampedArray(mw*mh*3);
    for(let y=0;y<mh;y++)for(let x=0;x<mw;x++){const q=(Math.min(h-1,Math.floor((y+.5)*h/mh))*w+Math.min(w-1,Math.floor((x+.5)*w/mw)))*4,p=(y*mw+x)*4,weight=1-mask.data[y*mw+x]/255;for(let k=0;k<3;k++)small[p+k]=data[q+k]*weight;small[p+3]=weight;}
    const size=2*radius+1;
    for(let y=0;y<mh;y++)for(let k=0;k<4;k++){let sum=0;for(let d=-radius;d<=radius;d++)sum+=small[(y*mw+clamp(d,0,mw-1))*4+k];for(let x=0;x<mw;x++){tmp[(y*mw+x)*4+k]=sum/size;sum+=small[(y*mw+clamp(x+radius+1,0,mw-1))*4+k]-small[(y*mw+clamp(x-radius,0,mw-1))*4+k];}}
    const smooth=new Float32Array(small.length);
    for(let x=0;x<mw;x++)for(let k=0;k<4;k++){let sum=0;for(let d=-radius;d<=radius;d++)sum+=tmp[(clamp(d,0,mh-1)*mw+x)*4+k];for(let y=0;y<mh;y++){smooth[(y*mw+x)*4+k]=sum/size;sum+=tmp[(clamp(y+radius+1,0,mh-1)*mw+x)*4+k]-tmp[(clamp(y-radius,0,mh-1)*mw+x)*4+k];}}
    for(let y=0;y<mh;y++)for(let x=0;x<mw;x++){const p=(y*mw+x)*4,q=(Math.min(h-1,Math.floor((y+.5)*h/mh))*w+Math.min(w-1,Math.floor((x+.5)*w/mw)))*4,weight=smooth[p+3];for(let k=0;k<3;k++)out[(y*mw+x)*3+k]=weight>.0001?smooth[p+k]/weight:data[q+k];}
    return out;
  }
  function apply(data,w,h,mask,config,background=null){
    const c=normalize(config);if(!active(c)||!mask)return data;validate(data,w,h);
    if(c.style==='image'){if(!background)return data;validate(background.data,background.width,background.height);}
    const mw=mask.width,mh=mask.height;if(!mw||!mh||mask.data.length!==mw*mh)throw new RangeError('Invalid mask dimensions');
    const strength=c.strength/100,style=c.style,color=[1,3,5].map(i=>parseInt(c.color.slice(i,i+2),16)),blurred=style==='blur'?blurSmall(data,w,h,mask,Math.max(1,Math.round(Math.min(mw,mh)*(.018+.06*strength)))):null;
    for(let y=0;y<h;y++)for(let x=0;x<w;x++){
      const i=(y*w+x)*4,coords=coordinates(x,y,w,h,mw,mh),fg=sample(mask.data,coords)/255;
      if(style==='transparent'){data[i+3]*=fg;continue;}
      const mix=(1-fg)*strength;if(mix<=0)continue;
      let r=data[i],g=data[i+1],b=data[i+2];
      if(style==='blur'){r=sample(blurred,coords,3,0);g=sample(blurred,coords,3,1);b=sample(blurred,coords,3,2);}
      else if(style==='mono'){r=g=b=.2126*r+.7152*g+.0722*b;}
      else if(style==='dark'){r*=.23;g*=.23;b*=.23;}
      else if(style==='solid'){[r,g,b]=color;}
      else if(style==='image'){
        const bw=background.width,bh=background.height,scale=Math.max(w/bw,h/bh),sx=clamp((x-(w-1)/2)/scale+(bw-1)/2,0,bw-1),sy=clamp((y-(h-1)/2)/scale+(bh-1)/2,0,bh-1);
        const x0=Math.floor(sx),y0=Math.floor(sy),x1=Math.min(bw-1,x0+1),y1=Math.min(bh-1,y0+1),coord=[y0*bw+x0,y0*bw+x1,y1*bw+x0,y1*bw+x1,sx-x0,sy-y0],bg=background.data,opacity=sample(bg,coord,4,3)/255;
        r+= (sample(bg,coord,4,0)-r)*opacity;g+=(sample(bg,coord,4,1)-g)*opacity;b+=(sample(bg,coord,4,2)-b)*opacity;
      }
      else if(style==='studio'){const dx=w>1?x/(w-1)*2-1:0,dy=h>1?y/(h-1)*2-1:0,v=clamp(.65-(dx*dx+dy*dy)*.26,.12,.65);r=color[0]*(1-v)+255*v;g=color[1]*(1-v)+255*v;b=color[2]*(1-v)+255*v;}
      data[i]+=(r-data[i])*mix;data[i+1]+=(g-data[i+1])*mix;data[i+2]+=(b-data[i+2])*mix;
    }return data;
  }
  const api={styles,normalize,active,segment,apply,autoSeeds,resize,trackStep};root.SnapSubject=api;if(typeof module!=='undefined')module.exports=api;
})(globalThis);
