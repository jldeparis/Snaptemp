/* Independent, bounded tracking lane; every estimate is tied to a real acquired frame. */
'use strict';
importScripts('contour-flow.js?v=0.28.0');
let anchor=null,prior=null,generation=null;
self.onmessage=({data})=>{
  const started=performance.now();
  try{
    if(data.kind==='seed'){
      generation=data.generation;prior=null;anchor=SnapFlow.seed(data.gray,data.map,data.w,data.h);
      self.postMessage({kind:'seed',generation,valid:!!anchor,points:anchor?.points.length||0,ms:performance.now()-started});
    }else if(data.kind==='track'&&generation===data.generation){
      const result=SnapFlow.track(anchor,data.gray,prior);
      // Do not continue from an unverified transform. Wait for a new AI anchor.
      if(result.valid)prior=result.transform;else{anchor=null;prior=null;}
      self.postMessage({kind:'track',id:data.id,generation,...result,ms:performance.now()-started});
    }
  }catch(e){anchor=null;prior=null;self.postMessage({kind:data.kind,id:data.id,generation:data.generation,valid:false,reason:String(e?.message||e),ms:performance.now()-started});}
};
