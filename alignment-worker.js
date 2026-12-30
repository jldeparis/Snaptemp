/* Local geometric registration. Camera data stays in worker memory. */
'use strict';
importScripts('alignment.js?v=0.27.2','perspective.js?v=0.27.2');
let prior=null,lastGlobal=-Infinity;
self.onmessage=({data})=>{
  const started=performance.now(),{id,kind}=data;
  try{
    if(kind==='shape'){
      const {points,map,w,h,deform,shape,forceGlobal}=data;
      const tracking=!forceGlobal&&prior&&prior.width===w&&prior.height===h&&started-lastGlobal<1200;
      let result=SnapAlignment.match(points,map,w,h,deform,shape,tracking?prior:null),mode=tracking?'local':'global';
      // Never retain an unreliable local hypothesis or indefinitely follow a wrong copy.
      if(tracking&&(!result.reliable||result.best<78)){
        result=SnapAlignment.match(points,map,w,h,deform,shape);mode='global';
      }
      if(mode==='global')lastGlobal=performance.now();
      prior=result.reliable?result:null;
      self.postMessage({id,kind,result,mode,ms:performance.now()-started});
    }else if(kind==='pose'){
      const {rgba,w,h,target}=data;
      const live=SnapPerspective.describe(rgba,w,h),pose=SnapPerspective.estimate(SnapPerspective.match(target.features,live),w,h);
      const disk=pose&&SnapPerspective.disk(pose),quality=pose&&SnapPerspective.verify(target.evidence,rgba,pose);
      self.postMessage({id,kind,geometry:disk&&quality?.reliable?{...disk,quality}:null,ms:performance.now()-started});
    }
  }catch(e){self.postMessage({id,kind,error:String(e?.message||e)});}
};
