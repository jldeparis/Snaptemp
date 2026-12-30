/* Local reference contour extraction, independent of the capture pipeline. */
(function(root){
  'use strict';
  function fitRect(w,h,iw,ih){
    if(!(w>0&&h>0&&iw>0&&ih>0))return {x:0,y:0,width:0,height:0};
    const s=Math.min(w/iw,h/ih),width=iw*s,height=ih*s;
    return {x:(w-width)/2,y:(h-height)/2,width,height};
  }
  function detect(rgba,w,h){
    const n=w*h,gray=new Float32Array(n),blur=new Float32Array(n),mag=new Float32Array(n),dir=new Uint8Array(n),edges=new Uint8Array(n);
    for(let i=0;i<n;i++){const j=i*4,a=rgba[j+3]/255;gray[i]=(rgba[j]*.2126+rgba[j+1]*.7152+rgba[j+2]*.0722)*a+127*(1-a);}
    blur.set(gray);
    for(let y=1;y<h-1;y++)for(let x=1;x<w-1;x++){const i=y*w+x;blur[i]=(gray[i-w-1]+2*gray[i-w]+gray[i-w+1]+2*gray[i-1]+4*gray[i]+2*gray[i+1]+gray[i+w-1]+2*gray[i+w]+gray[i+w+1])/16;}
    for(let y=1;y<h-1;y++)for(let x=1;x<w-1;x++){
      const i=y*w+x,gx=blur[i-w+1]+2*blur[i+1]+blur[i+w+1]-blur[i-w-1]-2*blur[i-1]-blur[i+w-1],gy=blur[i+w-1]+2*blur[i+w]+blur[i+w+1]-blur[i-w-1]-2*blur[i-w]-blur[i-w+1];
      mag[i]=Math.min(255,Math.hypot(gx,gy)/4);
      const ax=Math.abs(gx),ay=Math.abs(gy);
      dir[i]=ay<=.4142*ax?0:ax<=.4142*ay?2:gx*gy>=0?1:3;
    }
    const offsets=[1,w+1,w,w-1];
    // Suppress non-maxima across the gradient to retain narrow contours.
    for(let y=1;y<h-1;y++)for(let x=1;x<w-1;x++){
      const i=y*w+x,d=offsets[dir[i]],v=mag[i];
      if(v>mag[i-d]&&v>=mag[i+d])edges[i]=Math.round(v);
    }
    return edges;
  }
  function render(edges,w,h,threshold=35,color='#d9fb76'){
    const level=Math.max(0,Math.min(100,Number(threshold)||0)),cut=8+level*1.6;
    const hex=/^#[0-9a-f]{6}$/i.test(color)?color:'#d9fb76',rgb=[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16));
    const data=new Uint8ClampedArray(w*h*4);let count=0;
    for(let i=0;i<edges.length;i++)if(edges[i]>=cut){
      const j=i*4;data[j]=rgb[0];data[j+1]=rgb[1];data[j+2]=rgb[2];data[j+3]=255;count++;
    }
    return {data,count};
  }
  // Remove small disconnected regions, fill holes, and retain only external boundaries.
  function silhouette(mask,mw,mh,w,h,threshold=35,simplify=45,color='#d9fb76'){
    const n=mw*mh,cut=64+Math.max(0,Math.min(100,threshold))*1.6;
    let binary=Uint8Array.from(mask,v=>v>=cut?1:0);
    const radius=Math.round(Math.max(0,Math.min(100,simplify))*Math.min(mw,mh)/6500);
    if(radius>0){
      const integral=new Uint32Array((mw+1)*(mh+1)),stride=mw+1;
      for(let y=0;y<mh;y++){let row=0;for(let x=0;x<mw;x++){row+=binary[y*mw+x];integral[(y+1)*stride+x+1]=integral[y*stride+x+1]+row;}}
      const smooth=new Uint8Array(n);
      for(let y=0;y<mh;y++)for(let x=0;x<mw;x++){
        const a=Math.max(0,x-radius),b=Math.min(mw,x+radius+1),c=Math.max(0,y-radius),d=Math.min(mh,y+radius+1);
        smooth[y*mw+x]=2*(integral[d*stride+b]-integral[c*stride+b]-integral[d*stride+a]+integral[c*stride+a])>=(b-a)*(d-c)?1:0;
      }
      binary=smooth;
    }
    const labels=new Int32Array(n),queue=new Int32Array(n),sizes=[0];let largest=0;
    function flood(seed,target,label){
      let head=0,tail=0;queue[tail++]=seed;labels[seed]=label;
      const add=i=>{if(binary[i]===target&&!labels[i]){labels[i]=label;queue[tail++]=i;}};
      while(head<tail){const i=queue[head++],x=i%mw,y=Math.floor(i/mw);
        if(x>0)add(i-1);if(x+1<mw)add(i+1);if(y>0)add(i-mw);if(y+1<mh)add(i+mw);
      }
      return tail;
    }
    for(let i=0;i<n;i++)if(binary[i]&&!labels[i]){const k=sizes.length,size=flood(i,1,k);sizes.push(size);largest=Math.max(largest,size);}
    const result=new Uint8Array(w*h);
    if(largest<Math.max(4,n*.002)||largest>n*.98)return render(result,w,h,0,color);
    const min=Math.max(4,largest*(.02+.18*simplify/100),n*.001);
    for(let i=0;i<n;i++)if(binary[i]&&sizes[labels[i]]<min)binary[i]=0;
    labels.fill(0);
    for(let i=0;i<n;i++)if((i<mw||i>=n-mw||i%mw===0||i%mw===mw-1)&&!binary[i]&&!labels[i])flood(i,0,-1);
    // All background components not connected to the image border are holes.
    for(let i=0;i<n;i++)if(!binary[i]&&labels[i]!==-1)binary[i]=1;
    const inside=(x,y)=>x>=0&&y>=0&&x<w&&y<h&&binary[Math.min(mh-1,Math.floor(y*mh/h))*mw+Math.min(mw-1,Math.floor(x*mw/w))];
    const thickness=Math.max(1,Math.round(Math.max(w,h)/420));
    for(let y=0;y<h;y++)for(let x=0;x<w;x++)if(inside(x,y)&&(!inside(x-thickness,y)||!inside(x+thickness,y)||!inside(x,y-thickness)||!inside(x,y+thickness)))result[y*w+x]=255;
    return render(result,w,h,0,color);
  }
  // The reference and the live worker share the same segmentation and rendering.
  function localMask(rgba,w,h,subject=root.SnapSubject){
    const small=subject.resize(rgba,w,h,192);
    return subject.segment(small.data,small.width,small.height,{seeds:subject.autoSeeds(small.data,small.width,small.height)});
  }
  function outline(source,mode,settings,mask=null){
    const {rgba,width:w,height:h}=source,{threshold,simplify,color}=settings;
    if(mode==='edges'){
      source.edges??=detect(rgba,w,h);
      return render(source.edges,w,h,threshold,color);
    }
    return mask?silhouette(mask.data,mask.width,mask.height,w,h,threshold,simplify,color):{data:new Uint8ClampedArray(w*h*4),count:0};
  }
  function gesture(pose,frame,from,to){
    if(!from.length||from.length!==to.length||!frame.width||!frame.height)return {...pose};
    const center=pts=>({x:pts.reduce((a,p)=>a+p.x,0)/pts.length,y:pts.reduce((a,p)=>a+p.y,0)/pts.length}),a=center(from),b=center(to);
    let scale=pose.scale,angle=0;
    if(from.length===2){
      const vector=p=>({x:p[1].x-p[0].x,y:p[1].y-p[0].y}),v=vector(from),u=vector(to),d=Math.hypot(v.x,v.y);
      if(d>5){scale=Math.max(.35,Math.min(5,pose.scale*Math.hypot(u.x,u.y)/d));angle=Math.atan2(u.y,u.x)-Math.atan2(v.y,v.x);}
    }
    const k=scale/pose.scale,c=Math.cos(angle),s=Math.sin(angle),cx=frame.x+frame.width/2,cy=frame.y+frame.height/2,dx=cx+pose.x*frame.width-a.x,dy=cy+pose.y*frame.height-a.y;
    return {x:Math.max(-2,Math.min(2,(b.x+k*(c*dx-s*dy)-cx)/frame.width)),y:Math.max(-2,Math.min(2,(b.y+k*(s*dx+c*dy)-cy)/frame.height)),scale,angle:((pose.angle+angle*180/Math.PI+540)%360)-180};
  }
  const api={fitRect,detect,render,silhouette,localMask,outline,gesture};
  root.SnapReference=api;if(typeof module!=='undefined')module.exports=api;
})(globalThis);
