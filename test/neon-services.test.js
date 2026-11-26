const {test}=require('node:test');
const assert=require('node:assert/strict');
const {createNeonServices}=require('../lib/neon-services');
const event={sport:'Basketball',level:'Junior girls',date:'2026-12-01',start:'11:45',end:'12:25',place:'Main gym'};
test('AI drafts use branch model discovery and keep provider credentials out of returned text',async()=>{
 const calls=[];
 const service=createNeonServices({env:{NEON_AI_GATEWAY_BASE_URL:'https://gateway.example',NEON_AI_GATEWAY_TOKEN:'test-token'},request:async(url,options)=>{
  calls.push({url:String(url),options});
  return {ok:true,json:async()=>String(url).endsWith('/models')?{data:[{id:'unavailable',enabled:false},{id:'available',enabled:true}]}:{choices:[{message:{content:'Basketball tryouts: Main gym.'}}]}};
 }});
 assert.equal(await service.draftTryout(event),'Basketball tryouts: Main gym.');assert.equal(calls.length,2);
 assert.equal(JSON.parse(calls[1].options.body).model,'available');assert.equal(calls[1].options.headers.Authorization,'Bearer test-token');
});
test('missing configuration, blocked models and provider failures are explicit',async()=>{
 await assert.rejects(createNeonServices({env:{}}).draftTryout(event),/not configured/);
 const env={NEON_AI_GATEWAY_BASE_URL:'https://gateway.example',NEON_AI_GATEWAY_TOKEN:'test-token'};
 await assert.rejects(createNeonServices({env,request:async()=>({ok:true,json:async()=>({data:[{id:'locked',enabled:false}]})})}).draftTryout(event),/No AI models/);
 await assert.rejects(createNeonServices({env,request:async()=>({ok:false,status:403})}).draftTryout(event),/model access and credits/);
});
test('Realtime seals only the fixed public schedule query, never arbitrary browser SQL',async()=>{
 let options,sql;
 const service=createNeonServices({env:{DATABASE_URL:'postgresql://example.invalid/school',NEON_REALTIME_SECRET:'test-secret',NEON_REALTIME_URL:'wss://realtime.example'},makeRealtime:{createRealtime:input=>{options=input;return {seal:async()=>({capability:'test-capability',expiresAt:1,queryFingerprint:'test'})};},rawSql:query=>{sql=query;return query;}}});
 const result=await service.sealSchedules();assert.equal(options.db,'school');assert.equal(sql,'SELECT id, payload FROM parkdale_schedules WHERE id = 1');assert(!JSON.stringify(result).includes('test-secret'));
});
test('installed Realtime SDK encrypts a capability locally with an isolated test key',async()=>{
 const secret='nrt_live_1'+require('node:crypto').randomBytes(32).toString('base64url');
 const service=createNeonServices({env:{DATABASE_URL:'postgresql://example.invalid/school',NEON_REALTIME_SECRET:secret,NEON_REALTIME_URL:'wss://realtime.example'}});
 const result=await service.sealSchedules();assert.equal(typeof result.query.capability,'string');assert(result.query.expiresAt>Date.now());assert(!JSON.stringify(result).includes(secret));
});
