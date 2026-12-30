/* Browser camera selection and native zoom capabilities. */
(function(root){
  'use strict';
  function devices(entries){
    const unique=new Set();
    return entries.filter(d=>d.kind==='videoinput'&&d.deviceId&&!unique.has(d.deviceId)&&unique.add(d.deviceId)).map((d,i)=>({id:d.deviceId,label:d.label||'Caméra '+(i+1)}));
  }
  function constraints(target,id,extendedZoom=false){
    const video={width:{ideal:1920},height:{ideal:1080}};
    if(id)video.deviceId={exact:id};else video.facingMode={ideal:target==='user'?'user':'environment'};
    if(extendedZoom)video.zoom=true;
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
  function clampZoom(value,range){const v=Math.max(range.min,Math.min(range.max,Number(value)));if(v===range.max||v===range.min)return v;return Math.max(range.min,Math.min(range.max,Number((range.min+Math.round((v-range.min)/range.step)*range.step).toFixed(8))));}
  function zoomStops(range){
    if(!range)return [];
    return [...new Set([range.min,.5,1,2,3,5,10,range.max].filter(v=>v>=range.min&&v<=range.max&&Math.abs(clampZoom(v,range)-v)<1e-6))].sort((a,b)=>a-b);
  }
  function diagnostic(entries,track,supportsZoom,permission){
    const inputs=entries.filter(d=>d.kind==='videoinput'),usable=devices(entries),range=zoomRange(track);
    let settings={};try{settings=track?.getSettings?.()||{};}catch{}
    return ['Entrées vidéo déclarées : '+inputs.length,'Caméras sélectionnables : '+usable.length,...usable.map((d,i)=>(i+1)+'. '+d.label),
      'Entrées sans identifiant : '+inputs.filter(d=>!d.deviceId).length,'Zoom pris en charge par le navigateur : '+(supportsZoom?'oui':'non'),
      'État déclaré par Chrome (zoom étendu) : '+permission,'Caméra active : '+(track?.label||'aucune'),
      'Résolution du flux : '+(settings.width&&settings.height?settings.width+' × '+settings.height:'non disponible'),
      'Plage de zoom exposée : '+(range?range.min+'× à '+range.max+'×':'non disponible'),
      'Zoom actuel : '+(range?range.value+'×':'non disponible')].join('\n');
  }
  function readPrefs(value){
    const prefs={user:'',environment:'',last:'',lastFacing:'environment'};
    if(value&&typeof value==='object'){
      for(const k of ['user','environment','last'])if(typeof value[k]==='string'&&value[k].length<512)prefs[k]=value[k];
      if(value.lastFacing==='user')prefs.lastFacing='user';
    }
    return prefs;
  }
  const api={devices,constraints,facing,zoomRange,clampZoom,zoomStops,diagnostic,readPrefs};root.SnapCamera=api;if(typeof module!=='undefined')module.exports=api;
})(globalThis);
