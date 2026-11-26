require('../lib/load-env');
const {createDatabaseScheduleStore}=require('../lib/database-schedules');
const {fetch:remoteFetch,WebSocket,EnvHttpProxyAgent}=require('undici');
const origin=process.env.NEON_CHECK_ORIGIN||'http://localhost:3000';
const code=process.env.ATHLETICS_EDITOR_CODE;
const names={postgres:['DATABASE_URL'],ai:['NEON_AI_GATEWAY_BASE_URL','NEON_AI_GATEWAY_TOKEN','ATHLETICS_EDITOR_CODE'],realtime:['DATABASE_URL','NEON_REALTIME_URL','NEON_REALTIME_SECRET','ATHLETICS_EDITOR_CODE']};
async function api(route,body){
 const response=await fetch(new URL(route,origin),{method:body?'POST':'GET',headers:{'Content-Type':'application/json',...(code?{Authorization:'Bearer '+code}:{})},...(body?{body:JSON.stringify(body)}:{}),signal:AbortSignal.timeout(40000)});
 if(!response.ok)throw Error(`App request failed (HTTP ${response.status}).`);
 return response.json();
}
const event={sport:'Service connection check',date:'2026-12-01',start:'11:45',end:'12:25',place:'Test venue',detail:'Temporary verification event',level:'All grades'};
async function run(name,check){
 const missing=names[name].filter(key=>!process.env[key]);
 if(missing.length){console.error(`BLOCKED ${name}: missing ${missing.join(', ')}.`);process.exitCode=1;return;}
 try{await check();console.log(`PASS ${name}: live end-to-end check completed.`);}
 catch(error){console.error(`FAIL ${name}: ${error.safeMessage||'Live service check did not complete. Check credentials, network access, and service availability.'}`);process.exitCode=1;}
}
(async()=>{
 await run('postgres',async()=>{const data=await createDatabaseScheduleStore().read();if(!Number.isInteger(data.revision))throw Error();await api('/api/health');});
 await run('ai',async()=>{const result=await api('/api/editor/tryout-draft',event);if(!result.text?.trim())throw Error();});
 await run('realtime',async()=>{
  const {createRealtimeClient}=await import('@neon/realtime/client');
  const settings=await api('/api/schedules/live');
  const dispatcher=new EnvHttpProxyAgent();
  const client=createRealtimeClient({url:settings.url,webSocketFactory:(url,protocols)=>new WebSocket(url,{protocols,dispatcher})});
  const subscription=client.subscribe(settings.query);
  let createdId=null;
  function waitFor(predicate){return new Promise((resolve,reject)=>{
   let remove=()=>{};
   const timer=setTimeout(()=>{remove();reject(Error('Realtime timeout'));},30000);
   const listener=snapshot=>{if(snapshot.status==='error'){clearTimeout(timer);remove();reject(Error('Realtime subscription failed'));}else if(snapshot.status==='live'&&predicate(snapshot.data?.[0]?.payload)){clearTimeout(timer);remove();resolve();}};
   remove=subscription.onChange(listener);listener(subscription.getSnapshot());
  });}
  try{
   await waitFor(data=>Boolean(data));
   const current=await api('/api/schedules');
   const saved=await api('/api/schedules',{revision:current.revision,category:'intramurals',action:'upsert',event});
   createdId=saved.intramurals.at(-1).id;
   await waitFor(data=>data?.intramurals.some(item=>item.id===createdId));
  }finally{
   if(createdId){
    try{const current=await api('/api/schedules');await api('/api/schedules',{revision:current.revision,category:'intramurals',action:'delete',id:createdId});}
    catch{console.error('Cleanup could not remove the temporary Service connection check event. Remove it in the editor.');process.exitCode=1;}
   }
   subscription.unsubscribe();client.close();await dispatcher.close();
  }
 });
})().catch(()=>{console.error('Neon verification could not finish.');process.exitCode=1;});
