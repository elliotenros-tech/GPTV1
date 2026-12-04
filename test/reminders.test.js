const {test}=require('node:test');
const assert=require('node:assert/strict');
const {dueReminders,validateSubscription,createReminderService}=require('../lib/reminders');
const event={id:'e1',sport:'Basketball',date:'2026-11-30',start:'15:00',place:'Gym'};
const data=event=>({intramurals:[event],tryouts:[]});
test('reminders target Toronto time an hour before and tolerate only short delays',()=>{
 assert.equal(dueReminders(data(event),new Date('2026-11-30T19:00:00Z')).length,1);
 assert.equal(dueReminders(data(event),new Date('2026-11-30T19:14:00Z')).length,1);
 for(const time of ['18:59','19:15','20:00'])assert.equal(dueReminders(data(event),new Date(`2026-11-30T${time}:00Z`)).length,0);
 assert.equal(dueReminders(data({...event,date:'2026-07-01'}),new Date('2026-07-01T18:00:00Z')).length,1);
});
test('date ranges repeat daily, midnight works, and untimed or sample posts never remind',()=>{
 const range={...event,date:'2026-11-28',endDate:'2026-11-30'};
 assert.equal(dueReminders(data(range),new Date('2026-11-30T19:00:00Z')).length,1);
 assert.equal(dueReminders(data(range),new Date('2026-12-01T19:00:00Z')).length,0);
 assert.equal(dueReminders(data({...event,date:'2026-12-01',start:'00:30'}),new Date('2026-12-01T04:30:00Z')).length,1);
 for(const patch of [{sample:true},{informationOnly:true},{start:''},{start:undefined},{start:'undefined'}])assert.equal(dueReminders(data({...event,...patch}),new Date('2026-11-30T19:00:00Z')).length,0);
 const a=dueReminders(data(range),new Date('2026-11-29T19:00:00Z'))[0],b=dueReminders(data(range),new Date('2026-11-30T19:00:00Z'))[0];assert.notEqual(a.key,b.key);
});
const sub={endpoint:'https://web.push.apple.com/example',keys:{p256dh:Buffer.concat([Buffer.from([4]),Buffer.alloc(64)]).toString('base64url'),auth:Buffer.alloc(16).toString('base64url')}};
test('push subscriptions accept known HTTPS vendors and reject arbitrary URLs and bad keys',()=>{
 assert.deepEqual(validateSubscription({subscription:sub}),sub);
 for(const endpoint of ['http://web.push.apple.com/test','https://localhost/test','https://web.push.apple.com.evil.test/test','https://user@web.push.apple.com/test','https://web.push.apple.com:444/test'])assert.throws(()=>validateSubscription({subscription:{...sub,endpoint}}));
 assert.throws(()=>validateSubscription({subscription:{...sub,keys:{...sub.keys,auth:'bad'}}}));
});
function fakeDb(){
 const subscriptions=new Map(),receipts=new Map();
 const sql=async(strings,...values)=>{
  const query=strings.join('?');
  if(query.startsWith('CREATE TABLE'))return [];
  if(query.startsWith('INSERT INTO parkdale_push (')){subscriptions.set(values[0],{id:values[0],subscription:JSON.parse(values[1])});return [];}
  if(query.startsWith('SELECT subscription FROM parkdale_push WHERE')){const row=subscriptions.get(values[0]);return row?.subscription.keys.auth===values[1]?[row]:[];}
  if(query.startsWith('SELECT id, subscription'))return [...subscriptions.values()];
  if(query.startsWith('DELETE FROM parkdale_push WHERE id=')){const row=subscriptions.get(values[0]);if(values.length===1||row?.subscription.keys.auth===values[1])subscriptions.delete(values[0]);return [];}
  if(query.startsWith('INSERT INTO parkdale_push_receipts')){if(receipts.has(values[0]))return [];receipts.set(values[0],'sending');return [{id:values[0]}];}
  if(query.startsWith('UPDATE parkdale_push_receipts')){receipts.set(values[0],query.includes("'sent'")?'sent':'expired');return [];}
  if(query.startsWith('DELETE FROM parkdale_push_receipts WHERE id=')){receipts.delete(values[0]);return [];}
  if(query.startsWith('DELETE FROM'))return [];
  throw Error('Unexpected query '+query);
 };return {sql,subscriptions,receipts};
}
const config={DATABASE_URL:'test',VAPID_PUBLIC_KEY:'test',VAPID_PRIVATE_KEY:'test',VAPID_SUBJECT:'https://school.test',NOTIFICATIONS_CRON_SECRET:'test'};
test('persisted subscriptions dispatch once per occurrence across service restarts',async()=>{
 const db=fakeDb(),deliveries=[];const options={sql:db.sql,config,clock:()=>new Date('2026-11-30T19:00:00Z'),send:async(subscription,payload)=>deliveries.push({subscription,payload})};
 const service=createReminderService(options);await service.save(sub);
 assert.deepEqual(await service.dispatch(data(event)),{sent:1,failed:0,due:1});
 assert.deepEqual(await createReminderService(options).dispatch(data(event)),{sent:0,failed:0,due:1});
 assert.equal(deliveries.length,1);assert.match(deliveries[0].payload.title,/Basketball/);
 await service.remove({...sub,keys:{...sub.keys,auth:'different'}});assert.equal(db.subscriptions.size,1);
 await service.remove(sub);assert.equal(db.subscriptions.size,0);
});
test('temporary push failures retry and expired endpoints are removed',async()=>{
 for(const statusCode of [503,410]){
  const db=fakeDb();let attempts=0;
  const service=createReminderService({sql:db.sql,config,clock:()=>new Date('2026-11-30T19:00:00Z'),send:async()=>{attempts++;if(attempts===1)throw {statusCode};}});
  await service.save(sub);assert.equal((await service.dispatch(data(event))).failed,1);
  const second=await service.dispatch(data(event));
  assert.equal(second.sent,statusCode===410?0:1);assert.equal(db.subscriptions.size,statusCode===410?0:1);
 }
});


test('device test requires its stored subscription, sends only there, and throttles repeated tests',async()=>{
 const db=fakeDb(),sent=[];
 const service=createReminderService({sql:db.sql,config,send:async(subscription,payload)=>sent.push({subscription,payload})});
 await assert.rejects(()=>service.testDevice(sub),/not registered/);
 await service.save(sub);
 await assert.rejects(()=>service.testDevice({...sub,keys:{...sub.keys,auth:'wrong'}}),/not registered/);
 assert.equal((await service.testDevice(sub)).accepted,true);
 assert.equal(sent.length,1);assert.deepEqual(sent[0].subscription,sub);assert.match(sent[0].payload.title,/test/);
 await assert.rejects(()=>service.testDevice(sub),/one minute/);
});
test('device test reports expired subscriptions without exposing push credentials',async()=>{
 const db=fakeDb(),service=createReminderService({sql:db.sql,config,send:async()=>{throw {statusCode:410};}});
 await service.save(sub);await assert.rejects(()=>service.testDevice(sub),/expired/);assert.equal(db.subscriptions.size,0);
});
