import {createRealtimeClient} from '@neon/realtime/client';
let client,subscription,timer,stopped=false;
async function config(){const r=await fetch('/api/schedules/live',{cache:'no-store'});if(!r.ok)throw Error('Realtime unavailable');return r.json();}
function stop(){clearTimeout(timer);subscription?.unsubscribe();client?.close();subscription=null;client=null;}
async function connect(){
 try{
  const settings=await config();if(stopped)return;
  client=createRealtimeClient({url:settings.url});
  subscription=client.subscribe(settings.query);
  subscription.onChange(snapshot=>{
   const payload=snapshot.data?.[0]?.payload;
   if(snapshot.status==='live'&&payload)window.dispatchEvent(new CustomEvent('parkdale:schedules',{detail:payload}));
  });
  subscription.onStateChange(state=>{if(state.status==='error'){stop();if(!stopped)timer=setTimeout(connect,30000);}});
  scheduleRenewal(settings.query);
 }catch{stop();if(!stopped)timer=setTimeout(connect,60000);}
}
function scheduleRenewal(query){timer=setTimeout(async()=>{
 try{const settings=await config();if(stopped||!subscription)return;await subscription.renew(settings.query);scheduleRenewal(settings.query);}
 catch{stop();if(!stopped)timer=setTimeout(connect,30000);}
},Math.max(1000,query.expiresAt-Date.now()-10000));}
window.addEventListener('pagehide',()=>{stopped=true;stop();});
window.addEventListener('pageshow',event=>{if(event.persisted){stopped=false;connect();}});
connect();
