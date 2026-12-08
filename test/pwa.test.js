const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const root=path.join(__dirname,'../public');
function worker(fetch){
 const handlers={},deleted=[];
 const cached=new Response('Offline page');
 const self={location:{origin:'https://school.example'},clients:{claim:async()=>{}},addEventListener:(name,handler)=>{handlers[name]=handler;},skipWaiting:()=>{}};
 vm.runInNewContext(fs.readFileSync(path.join(root,'sw.js'),'utf8'),{self,URL,Response,fetch,caches:{match:async()=>cached,keys:async()=>['unrelated-app','parkdale-pwa-old','parkdale-pwa-v2','parkdale-pwa-v3'],delete:async name=>deleted.push(name),open:async()=>({addAll:async()=>{}})}});
 return {handlers,deleted};
}
test('manifest uses standalone mode and valid PNG icon sizes',()=>{
 const manifest=JSON.parse(fs.readFileSync(path.join(root,'manifest.webmanifest'),'utf8'));
 assert.equal(manifest.display,'standalone');assert.equal(manifest.scope,'/');
 for(const icon of manifest.icons){
  const file=fs.readFileSync(path.join(root,icon.src));
  assert.equal(file.subarray(1,4).toString(),'PNG');
  assert.equal(`${file.readUInt32BE(16)}x${file.readUInt32BE(20)}`,icon.sizes);
 }
 assert(fs.existsSync(path.join(root,'icons/apple-touch-icon.png')));
});
test('service worker never intercepts API credentials, edits or cross-origin requests',()=>{
 const {handlers}=worker(()=>{throw Error('Must not fetch');});
 for(const request of [
  {url:'https://school.example/api/schedules',method:'GET',mode:'cors'},
  {url:'https://school.example/api/schedules/live',method:'GET',mode:'cors'},
  {url:'https://school.example/api/editor/session',method:'POST',mode:'cors'},
  {url:'https://other.example/',method:'GET',mode:'navigate'}
 ])handlers.fetch({request,respondWith:()=>assert.fail('Request was intercepted')});
});
test('navigation uses the network and falls back to a dedicated offline page',async()=>{
 let response;
 const online=worker(async()=>new Response('Current site'));
 online.handlers.fetch({request:{url:'https://school.example/',method:'GET',mode:'navigate'},respondWith:value=>{response=value;}});
 assert.equal(await(await response).text(),'Current site');
 const offline=worker(async()=>{throw Error('Offline');});
 offline.handlers.fetch({request:{url:'https://school.example/manage',method:'GET',mode:'navigate'},respondWith:value=>{response=value;}});
 assert.equal(await(await response).text(),'Offline page');
});
test('activation removes only old Parkdale caches',async()=>{
 const {handlers,deleted}=worker(()=>{});let activation;
 handlers.activate({waitUntil:promise=>{activation=promise;}});await activation;
 assert.deepEqual(deleted,['parkdale-pwa-old','parkdale-pwa-v2','parkdale-pwa-v3']);
});

test('push displays a notification and limits its target to app schedule views',async()=>{
 const handlers={},shown=[];
 const self={location:{origin:'https://school.example'},registration:{showNotification:async(title,options)=>shown.push({title,options})},addEventListener:(name,handler)=>{handlers[name]=handler;}};
 vm.runInNewContext(fs.readFileSync(path.join(root,'sw.js'),'utf8'),{self,URL});
 let pending;handlers.push({data:{json:()=>({title:'Basketball',body:'Gym',tag:'event-1',url:'https://evil.example'})},waitUntil:value=>pending=value});await pending;
 assert.equal(shown[0].title,'Basketball');assert.equal(shown[0].options.data.url,'/?view=intramurals');
 handlers.push({data:{json:()=>({title:'Tryouts',url:'/?view=tryouts'})},waitUntil:value=>pending=value});await pending;
 assert.equal(shown[1].options.data.url,'/?view=tryouts');
});
