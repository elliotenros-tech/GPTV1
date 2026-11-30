(()=>{
 const button=document.querySelector('#toggle-reminders'),notice=document.querySelector('#reminder-status');
 let config,registration,subscription;
 const say=message=>notice.textContent=message;
 const installed=()=>matchMedia('(display-mode: standalone)').matches||navigator.standalone===true;
 const ios=/iPad|iPhone|iPod/.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
 function refresh(){button.textContent=subscription?'Turn off reminders':'Turn on reminders';}
 function decode(key){return Uint8Array.from(atob(key.replace(/-/g,'+').replace(/_/g,'/')+'='.repeat((4-key.length%4)%4)),c=>c.charCodeAt(0));}
 async function save(sub,method='POST'){
  const response=await fetch('/api/notifications/subscription',{method,headers:{'Content-Type':'application/json'},body:JSON.stringify({subscription:sub.toJSON()})});
  if(!response.ok)throw Error('Could not save reminder settings. Please try again.');
 }
 async function start(){
  if(ios&&!installed()){say('On iPhone, add this app to your Home Screen in Safari first, then open it there to enable reminders.');button.hidden=true;return;}
  if(!('serviceWorker'in navigator)||!('PushManager'in window)||!('Notification'in window)){say('This browser does not support reminders. Try the installed app on a supported phone.');button.hidden=true;return;}
  try{const response=await fetch('/api/notifications/config',{cache:'no-store'});config=await response.json();
   if(!config.enabled){say('Reminders are waiting for the school’s notification setup.');button.hidden=true;return;}
   registration=await navigator.serviceWorker.ready;subscription=await registration.pushManager.getSubscription();
   if(subscription){try{await save(subscription);say('Reminders are on for timed events and tryouts.');}catch{say('Could not confirm your reminders. Turn them off and on again to retry.');}}
   button.disabled=false;refresh();
  }catch{say('Reminder settings could not load. Reopen the app to retry.');}
 }
 button.addEventListener('click',async()=>{
  button.disabled=true;
  try{
   if(subscription){await save(subscription,'DELETE');await subscription.unsubscribe();subscription=null;say('Reminders are off on this device.');}
   else{
    // Permission is requested only from this explicit user action (required on iOS).
    const permission=await Notification.requestPermission();
    if(permission!=='granted'){say('Notifications are blocked or were not allowed. You can change this in your phone’s notification settings.');return;}
    let created;
    try{created=await registration.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:decode(config.publicKey)});await save(created);subscription=created;}
    catch(error){if(created)await created.unsubscribe().catch(()=>{});throw error;}
    say('Reminders are on. Timed events and tryouts send a reminder about one hour before, including each day of a date range.');
   }
  }catch(error){say(error.message||'Could not change reminders. Please retry.');}
  finally{button.disabled=false;refresh();}
 });
 start();
})();
