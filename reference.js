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
  const api={fitRect,detect,render};
  root.SnapReference=api;if(typeof module!=='undefined')module.exports=api;
})(globalThis);
