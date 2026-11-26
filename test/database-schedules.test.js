const {test}=require('node:test');
const assert=require('node:assert/strict');
const {createDatabaseScheduleStore}=require('../lib/database-schedules');
const {applyScheduleChange}=require('../lib/schedules');
const seed=require('../data/schedules-seed.json');

function fakeDatabase(){
 let payload=null,failOnce=false;
 const sql=async(parts,...values)=>{
  const query=parts.join('?');
  if(failOnce){failOnce=false;throw Error('Database unavailable');}
  if(query.startsWith('CREATE TABLE'))return [];
  if(query.startsWith('INSERT INTO')){payload??=JSON.parse(values[0]);return [];}
  if(query.startsWith('SELECT'))return payload?[{payload:structuredClone(payload)}]:[];
  if(query.startsWith('UPDATE')){
   if(String(payload.revision)!==values[1])return [];
   payload=JSON.parse(values[0]);return [{payload:structuredClone(payload)}];
  }
  throw Error('Unexpected SQL');
 };
 return {sql,fail:()=>{failOnce=true;}};
}
const example={sport:'Basketball',date:'2026-12-01',start:'11:45',end:'12:25',place:'Main gym',detail:'All grades'};

test('database events survive recreating the store without overwriting saved rows',async()=>{
 const database=fakeDatabase(),store=createDatabaseScheduleStore(database);
 const original=await store.read();assert.equal(original.revision,0);
 const changed=await store.change({revision:0,action:'upsert',category:'intramurals',event:example});
 assert.equal(changed.intramurals.at(-1).sample,false);
 assert.deepEqual(await createDatabaseScheduleStore(database).read(),changed);
});
test('database compare-and-swap allows one of two concurrent writes',async()=>{
 const store=createDatabaseScheduleStore(fakeDatabase());await store.read();
 const request={revision:0,action:'upsert',category:'intramurals',event:example};
 const results=await Promise.allSettled([store.change(request),store.change(request)]);
 assert.equal(results.filter(x=>x.status==='fulfilled').length,1);
 assert.equal(results.find(x=>x.status==='rejected').reason.status,409);
});
test('database initialization can retry after an outage',async()=>{
 const database=fakeDatabase();database.fail();const store=createDatabaseScheduleStore(database);
 await assert.rejects(store.read());assert.equal((await store.read()).revision,0);
});
test('backup import validates all rows, preserves tryout notes and retains the original on failure',()=>{
 const backup={intramurals:[example],tryouts:[{...example,level:'Junior girls',classroomCode:'abc1234',information:'Bring shoes.\nMeet in the gym.'}]};
 const imported=applyScheduleChange(seed,{revision:0,action:'import',backup});
 assert.equal(imported.intramurals.length,1);assert.equal(imported.tryouts[0].classroomCode,'abc1234');assert.equal(imported.tryouts[0].information,backup.tryouts[0].information);
 assert.equal(imported.revision,1);assert.equal(imported.intramurals[0].sample,false);
 assert.throws(()=>applyScheduleChange(seed,{revision:0,action:'import',backup:{...backup,tryouts:[{sport:'Invalid'}]}}));
 assert.equal(seed.revision,0);assert.equal(seed.intramurals.length,3);
 assert.throws(()=>applyScheduleChange(imported,{revision:0,action:'import',backup}),/another window/);
});
