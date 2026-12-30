/* Install guidance and a verified static-cache status, without interrupting capture. */
'use strict';
(()=>{
  const byId=id=>document.getElementById(id);
  const status=byId('pwaStatus'),install=byId('pwaInstall'),help=byId('pwaHelp');
  let promptEvent=null,registration=null,cacheReport=null,checking=false,installed=false,checkId=0;
  const standalone=()=>window.matchMedia('(display-mode: standalone)').matches||navigator.standalone===true;
  function showHelp(message){help.textContent=message;help.hidden=!message;}
  function render(){
    install.hidden=standalone()||installed;
    if(!('serviceWorker' in navigator)||!window.isSecureContext){status.textContent='Installation hors connexion indisponible dans ce contexte.';return;}
    if(registration?.waiting&&navigator.serviceWorker.controller){status.textContent='Mise à jour prête. Enregistrez vos photos puis fermez toutes les fenêtres de SnapTempo pour l’appliquer.';return;}
    if(cacheReport?.ready){status.textContent=(standalone()?'Application installée. ':'')+'Prêt hors connexion (IA incluse) · '+cacheReport.version;return;}
    status.textContent=checking?'Préparation du hors connexion et de l’IA…':'Cache hors connexion non confirmé. Ouvrez SnapTempo avec Internet.';
  }
  async function checkCache(){
    const controller=navigator.serviceWorker.controller;
    if(!controller){checking=true;render();return;}
    const channel=new MessageChannel(),id=++checkId;
    checking=true;cacheReport=null;render();
    const timer=setTimeout(()=>{channel.port1.close();if(id!==checkId)return;checking=false;render();},5000);
    channel.port1.onmessage=event=>{clearTimeout(timer);channel.port1.close();if(id!==checkId)return;cacheReport=event.data;checking=false;render();};
    try{controller.postMessage({type:'SNAPTEMPO_CACHE_STATUS'},[channel.port2]);}
    catch{clearTimeout(timer);channel.port1.close();checking=false;render();}
  }
  window.addEventListener('beforeinstallprompt',event=>{event.preventDefault();promptEvent=event;render();});
  window.addEventListener('appinstalled',()=>{promptEvent=null;installed=true;showHelp('Installation terminée. Lancez SnapTempo depuis votre écran d’accueil.');install.hidden=true;render();});
  install.addEventListener('click',async()=>{
    if(standalone())return;
    if(!promptEvent){showHelp('Dans Chrome : menu ⋮ → Installer l’application ou Ajouter à l’écran d’accueil.');return;}
    const pending=promptEvent;promptEvent=null;
    try{await pending.prompt();const choice=await pending.userChoice;if(choice.outcome!=='accepted')showHelp('Installation annulée. Vous pouvez réessayer depuis le menu Chrome.');}
    catch{showHelp('Utilisez le menu Chrome pour installer SnapTempo.');}
    render();
  });
  const media=window.matchMedia('(display-mode: standalone)');
  media.addEventListener?.('change',render);
  byId('pwaSettings').addEventListener('toggle',()=>{if(byId('pwaSettings').open&&navigator.serviceWorker?.controller)checkCache();});
  render();
  if(!('serviceWorker' in navigator)||!window.isSecureContext)return;
  navigator.serviceWorker.addEventListener('controllerchange',checkCache);
  if(navigator.serviceWorker.controller)checkCache();
  navigator.serviceWorker.register('./sw.js',{scope:'./',updateViaCache:'none'}).then(reg=>{
    registration=reg;
    reg.addEventListener('updatefound',()=>{reg.installing?.addEventListener('statechange',render);});
    checkCache();
    const installing=reg.installing;
    if(installing)installing.addEventListener('statechange',()=>{if(installing.state==='redundant'){checking=false;render();}});
    navigator.serviceWorker.ready.then(checkCache);
  }).catch(()=>{if(navigator.serviceWorker.controller){checkCache();return;}checking=false;status.textContent='Préparation hors connexion impossible. Réessayez avec Internet.';});
})();
