(()=>{
 if(!('serviceWorker' in navigator)||!window.isSecureContext)return;
 const button=document.querySelector('#install-app');
 const dialog=document.querySelector('#install-help');
 const installed=()=>matchMedia('(display-mode: standalone)').matches||navigator.standalone===true;
 let promptEvent,registration,reloading=false,updateRequested=false;
 button.hidden=installed();
 window.addEventListener('beforeinstallprompt',event=>{event.preventDefault();promptEvent=event;button.hidden=installed();});
 window.addEventListener('appinstalled',()=>{promptEvent=null;button.hidden=true;dialog.close();});
 button.addEventListener('click',async()=>{
  if(promptEvent){
   const event=promptEvent;promptEvent=null;
   try{await event.prompt();const result=await event.userChoice;if(result.outcome==='accepted')button.hidden=true;}catch{showHelp();}
  }else showHelp();
 });
 function showHelp(){
  const ios=/iPad|iPhone|iPod/.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
  document.querySelector('#install-instructions').textContent=ios?'In Safari, tap Share, then Add to Home Screen. Turn on Open as Web App if offered, then tap Add.':'In Chrome, open the browser menu and choose Install Parkdale Athletics or Add to Home screen. You may also see an install icon in the address bar.';
  if(typeof dialog.showModal==='function')dialog.showModal();else dialog.setAttribute('open','');
 }
 document.querySelector('#close-install-help').addEventListener('click',()=>dialog.close());
 dialog.addEventListener('click',event=>{if(event.target===dialog)dialog.close();});
 function offerUpdate(){document.querySelector('#app-update').hidden=false;}
 navigator.serviceWorker.register('/sw.js',{scope:'/',updateViaCache:'none'}).then(result=>{
  registration=result;
  if(result.waiting)offerUpdate();
  result.addEventListener('updatefound',()=>{
   const worker=result.installing;
   worker?.addEventListener('statechange',()=>{if(worker.state==='installed'&&navigator.serviceWorker.controller)offerUpdate();});
  });
 }).catch(()=>{/* The normal website remains available without installation support. */});
 document.querySelector('#update-app').addEventListener('click',()=>{if(registration?.waiting){updateRequested=true;registration.waiting.postMessage({type:'SKIP_WAITING'});}});
 navigator.serviceWorker.addEventListener('controllerchange',()=>{
  if(updateRequested&&!reloading&&registration?.active){reloading=true;location.reload();}
 });
})();
