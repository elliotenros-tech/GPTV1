const {applyScheduleChange}=require('./schedules');
const seed=require('../data/schedules-seed.json');

function createDatabaseScheduleStore({sql}={}){
 if(!sql){
  const {neon,neonConfig}=require('@neondatabase/serverless');
  const {fetch,EnvHttpProxyAgent}=require('undici');
  const dispatcher=new EnvHttpProxyAgent();
  neonConfig.fetchFunction=(url,options)=>fetch(url,{...options,dispatcher,signal:AbortSignal.timeout(15000)});
  sql=neon(process.env.DATABASE_URL);
 }
 let initialization;
 function initialize(){
  if(!initialization)initialization=(async()=>{
   await sql`CREATE TABLE IF NOT EXISTS parkdale_schedules (id integer PRIMARY KEY CHECK (id = 1), payload jsonb NOT NULL)`;
   await sql`INSERT INTO parkdale_schedules (id, payload) VALUES (1, ${JSON.stringify(seed)}::jsonb) ON CONFLICT (id) DO NOTHING`;
  })().catch(error=>{initialization=null;throw error;});
  return initialization;
 }
 async function read(){
  await initialize();
  const rows=await sql`SELECT payload FROM parkdale_schedules WHERE id = 1`;
  const data=rows[0]?.payload;
  if(!data||!Number.isInteger(data.revision)||!Array.isArray(data.intramurals)||!Array.isArray(data.tryouts))throw Error('Saved database schedules could not be read.');
  return data;
 }
 async function change(request){
  const current=await read();
  const updated=applyScheduleChange(current,request);
  const rows=await sql`UPDATE parkdale_schedules SET payload = ${JSON.stringify(updated)}::jsonb WHERE id = 1 AND payload->>'revision' = ${String(request.revision)} RETURNING payload`;
  if(!rows.length)throw Object.assign(Error('Schedules changed in another window. Reload the list before saving.'),{status:409});
  return rows[0].payload;
 }
 return {read,change};
}
module.exports={createDatabaseScheduleStore};
