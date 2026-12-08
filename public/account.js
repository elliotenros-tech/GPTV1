(()=>{
 const originalFetch=window.fetch.bind(window);
 window.fetch=async(...args)=>{const response=await originalFetch(...args);const requestUrl=new URL(typeof args[0]==='string'?args[0]:args[0].url,location.href);
  if(response.status===401&&requestUrl.origin===location.origin&&!requestUrl.pathname.startsWith('/api/editor/')&&requestUrl.pathname!=='/api/auth/logout'){
   // An editor-code failure is separate from a student's logged-in session.
   if(requestUrl.pathname==='/api/schedules'&&args[1]?.method==='POST')return response;
   location.replace('/login');
  }return response;
 };
 async function confirmSession(){try{const r=await originalFetch('/api/auth/me',{cache:'no-store'}),user=await r.json();if(!user.username)return location.replace('/login');document.documentElement.classList.remove('account-checking');}catch{location.replace('/login');}}
 document.querySelector('#logout-account').addEventListener('click',async e=>{
  e.target.disabled=true;
  try{
   if('serviceWorker'in navigator){const reg=await navigator.serviceWorker.getRegistration();const subscription=await reg?.pushManager?.getSubscription();if(subscription){try{await originalFetch('/api/notifications/subscription',{method:'DELETE',headers:{'Content-Type':'application/json'},body:JSON.stringify({subscription:subscription.toJSON()})});}catch{}await subscription.unsubscribe();}}
   const response=await originalFetch('/api/auth/logout',{method:'POST'});if(!response.ok)throw Error();location.replace('/login');
  }catch{e.target.disabled=false;document.querySelector('#account-status').textContent='Could not log out. Check your connection and try again.';}
 });
 window.addEventListener('pagehide',()=>document.documentElement.classList.add('account-checking'));
 window.addEventListener('pageshow',e=>{if(e.persisted)confirmSession();});confirmSession();
})();
