const {createHash}=require('node:crypto');
const zone=new Intl.DateTimeFormat('en-CA',{timeZone:'America/Toronto',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
function localParts(now){return Object.fromEntries(zone.formatToParts(now).filter(p=>p.type!=='literal').map(p=>[p.type,p.value]));}
function dueReminders(data,now=new Date()){
 // Compare Toronto wall time one hour ahead; DST is handled by the actual instant.
 const parts=localParts(new Date(+now+3600000));
 const date=`${parts.year}-${parts.month}-${parts.day}`,minutes=+parts.hour*60+ +parts.minute;
 const due=[];
 for(const category of ['intramurals','tryouts'])for(const event of data[category]||[]){
  if(event.sample||event.informationOnly||!/^([01]\d|2[0-3]):[0-5]\d$/.test(event.start||''))continue;
  if(!event.date||event.date>date||(event.endDate||event.date)<date)continue;
  const [h,m]=event.start.split(':').map(Number),late=minutes-(h*60+m);
  // Catch checks delayed up to 15 minutes; never send a reminder for an event already starting.
  if(late<0||late>=15)continue;
  const key=createHash('sha256').update(JSON.stringify([category,event.id,date,event.start])).digest('hex');
  due.push({key,category,event,date,payload:{title:`${event.sport} starts in about an hour`,body:[event.start+' · Toronto time',event.place].filter(Boolean).join(' · '),tag:key,url:category==='tryouts'?'/?view=tryouts':'/?view=intramurals'}});
 }
 return due;
}
function validateSubscription(input){
 const sub=input?.subscription;
 if(!sub||typeof sub.endpoint!=='string'||sub.endpoint.length>2048)throw Error('Invalid subscription.');
 const url=new URL(sub.endpoint);
 const allowed=url.hostname==='fcm.googleapis.com'||url.hostname==='updates.push.services.mozilla.com'||url.hostname.endsWith('.push.apple.com')||url.hostname==='web.push.apple.com'||url.hostname.endsWith('.notify.windows.com');
 if(url.protocol!=='https:'||url.port||url.username||url.password||!allowed)throw Error('Unsupported push service.');
 const keys=sub.keys;
 if(!keys||!/^[-_A-Za-z0-9]{87}$/.test(keys.p256dh)||!/^[-_A-Za-z0-9]{22}$/.test(keys.auth))throw Error('Invalid subscription keys.');
 const publicKey=Buffer.from(keys.p256dh,'base64url');
 if(publicKey.length!==65||publicKey[0]!==4)throw Error('Invalid subscription key.');
 return {endpoint:sub.endpoint,keys:{p256dh:keys.p256dh,auth:keys.auth}};
}
function createReminderService({sql,send,config=process.env,clock=()=>new Date()}={}){
 const enabled=Boolean(config.DATABASE_URL&&config.VAPID_PUBLIC_KEY&&config.VAPID_PRIVATE_KEY&&config.VAPID_SUBJECT&&config.NOTIFICATIONS_CRON_SECRET);
 let ready;
 function init(){return ready??=(async()=>{
  sql??=require('./neon-sql').createSql();
  await sql`CREATE TABLE IF NOT EXISTS parkdale_push (id text PRIMARY KEY, subscription jsonb NOT NULL, updated_at timestamptz NOT NULL DEFAULT now())`;
  await sql`CREATE TABLE IF NOT EXISTS parkdale_push_receipts (id text PRIMARY KEY, status text NOT NULL, claimed_at timestamptz NOT NULL DEFAULT now())`;
 })().catch(error=>{ready=null;throw error;});}
 const id=sub=>createHash('sha256').update(sub.endpoint).digest('hex');
 async function save(sub){await init();await sql`INSERT INTO parkdale_push (id, subscription) VALUES (${id(sub)}, ${JSON.stringify(sub)}::jsonb) ON CONFLICT (id) DO UPDATE SET subscription=EXCLUDED.subscription, updated_at=now()`;}
 async function remove(sub){await init();await sql`DELETE FROM parkdale_push WHERE id=${id(sub)} AND subscription->'keys'->>'auth'=${sub.keys.auth}`;}
 async function deliver(sub,payload){
  if(send)return send(sub,payload);
  return require('web-push').sendNotification(sub,JSON.stringify(payload),{TTL:900,timeout:10000,vapidDetails:{subject:config.VAPID_SUBJECT,publicKey:config.VAPID_PUBLIC_KEY,privateKey:config.VAPID_PRIVATE_KEY}});
 }
 const testCooldown=new Map();
 async function testDevice(sub){
  await init();
  const rows=await sql`SELECT subscription FROM parkdale_push WHERE id=${id(sub)} AND subscription->'keys'->>'auth'=${sub.keys.auth}`;
  if(!rows.length)throw Object.assign(Error('This device is not registered. Turn reminders off and on again.'),{status:409});
  const key=id(sub),now=Date.now();
  if(now-(testCooldown.get(key)||0)<60000)throw Object.assign(Error('Wait one minute before testing again.'),{status:429});
  if(testCooldown.size>10000)testCooldown.clear();testCooldown.set(key,now);
  try{await deliver(rows[0].subscription,{title:'Parkdale notification test',body:'This test was sent from the server to this device only.',tag:'parkdale-device-test',url:'/?view=intramurals'});}
  catch(error){
   const expired=[404,410].includes(error.statusCode);
   if(expired)await remove(sub);
   const message=expired?'This subscription expired. Turn reminders off and on again.':[401,403].includes(error.statusCode)?'The push service rejected the notification keys. Turn reminders off and on again; if this continues, the server keys need checking.':'The push service could not accept the test. Try again in a minute.';
   throw Object.assign(Error(message),{status:502});
  }
  return {accepted:true,message:'The push service accepted the test for this device. Check Notification Centre. This does not confirm the phone displayed it.'};
 }
 async function dispatch(data){
  await init();const jobs=dueReminders(data,clock());let sent=0,failed=0;
  if(!jobs.length)return {sent,failed,due:0};
  // Expire abandoned subscriptions and old delivery receipts.
  await sql`DELETE FROM parkdale_push WHERE updated_at < now() - interval '180 days'`;
  await sql`DELETE FROM parkdale_push_receipts WHERE claimed_at < now() - interval '7 days'`;
  const subscribers=await sql`SELECT id, subscription FROM parkdale_push`;
  // A small worker pool keeps pushes bounded without holding a single slow request over the whole list.
  const tasks=jobs.flatMap(job=>subscribers.map(sub=>({job,sub})));
  async function worker(){while(tasks.length){const {job,sub}=tasks.shift(),receipt=job.key+':'+sub.id;
   const claim=await sql`INSERT INTO parkdale_push_receipts (id,status) VALUES (${receipt},'sending') ON CONFLICT (id) DO UPDATE SET claimed_at=now(),status='sending' WHERE parkdale_push_receipts.status='sending' AND parkdale_push_receipts.claimed_at < now()-interval '5 minutes' RETURNING id`;
   if(!claim.length)continue;
   try{await deliver(sub.subscription,job.payload);await sql`UPDATE parkdale_push_receipts SET status='sent' WHERE id=${receipt}`;sent++;}
   catch(error){failed++;if([404,410].includes(error.statusCode)){await sql`DELETE FROM parkdale_push WHERE id=${sub.id}`;await sql`UPDATE parkdale_push_receipts SET status='expired' WHERE id=${receipt}`;}else await sql`DELETE FROM parkdale_push_receipts WHERE id=${receipt}`;}
  }}
  await Promise.all(Array.from({length:Math.min(5,tasks.length)},worker));return {sent,failed,due:jobs.length};
 }
 return {enabled,publicKey:config.VAPID_PUBLIC_KEY,save,remove,dispatch,testDevice};
}
module.exports={dueReminders,validateSubscription,createReminderService};
