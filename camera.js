/* Browser camera selection and native zoom capabilities. */
(function(root){
  'use strict';
  function devices(entries){
    const unique=new Set();
    return entries.filter(d=>d.kind==='videoinput'&&d.deviceId&&!unique.has(d.deviceId)&&unique.add(d.deviceId)).map((d,i)=>({id:d.deviceId,label:d.label||'Caméra '+(i+1)}));
  }
  function constraints(target,id){
    const video={width:{ideal:1920},height:{ideal:1080}};
    if(id)video.deviceId={exact:id};else video.facingMode={ideal:target==='user'?'user':'environment'};
    return {audio:false,video};
  }
  function facing(settings,label,fallback){
    if(['user','environment','left','right'].includes(settings.facingMode))return settings.facingMode;
    if(/front|user|selfie|avant|frontale/i.test(label||''))return 'user';
    if(/back|rear|environment|arrière|arriere/i.test(label||''))return 'environment';
    return fallback==='user'?'user':'environment';
  }
  function zoomRange(track){
    try{
      const z=track?.getCapabilities?.().zoom,s=track?.getSettings?.().zoom;
      if(!z||!Number.isFinite(z.min)||!Number.isFinite(z.max)||z.max<=z.min||!Number.isFinite(s))return null;
      return {min:z.min,max:z.max,step:Number.isFinite(z.step)&&z.step>0?z.step:.1,value:Math.max(z.min,Math.min(z.max,s))};
    }catch{return null;}
  }
  function clampZoom(value,range){return Math.max(range.min,Math.min(range.max,Number(value)));}
  function readPrefs(value){
    const prefs={user:'',environment:'',last:'',lastFacing:'environment'};
    if(value&&typeof value==='object'){
      for(const k of ['user','environment','last'])if(typeof value[k]==='string'&&value[k].length<512)prefs[k]=value[k];
      if(value.lastFacing==='user')prefs.lastFacing='user';
    }
    return prefs;
  }
  const api={devices,constraints,facing,zoomRange,clampZoom,readPrefs};root.SnapCamera=api;if(typeof module!=='undefined')module.exports=api;
})(globalThis);
