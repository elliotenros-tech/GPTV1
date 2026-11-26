const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const os=require('node:os');
const {createScoresStore}=require('../lib/scores-store');
const {createScoresService}=require('../lib/scores-service');
const html=fs.readFileSync(path.join(__dirname,'fixtures/tdsb-schedule.html'),'utf8');
const now=()=>new Date('2026-10-27T12:00:00-04:00');

test('official HTML imports persist parsed results across restarts, with correct date windows',async t=>{
 const directory=fs.mkdtempSync(path.join(os.tmpdir(),'parkdale-scores-'));t.after(()=>fs.rmSync(directory,{recursive:true,force:true}));
 const storage=createScoresStore({file:path.join(directory,'scores.json')});
 const service=createScoresService({storage,mode:'snapshot',now});
 const result=await service.importHtml(html+'<script>window.untrusted=true</script><input value="not-retained">');
 assert.equal(result.imported,27);assert.equal(result.source,'import');assert.equal(result.scores.length,12);assert.equal(result.upcoming.length,6);
 const stored=JSON.stringify(await storage.read());assert(!stored.includes('<script>'));assert(!stored.includes('not-retained'));
 const restarted=createScoresService({storage,mode:'snapshot',now});assert.equal((await restarted()).source,'import');assert.equal((await restarted()).scores.length,12);
 await assert.rejects(service.importHtml('<html>Not a results page</html>'),/No recognizable Parkdale/);
 assert.equal(JSON.stringify(await storage.read()),stored);
 const later=createScoresService({storage,mode:'snapshot',now:()=>new Date('2026-11-26T12:00:00-05:00')});
 assert.equal((await later()).scores.length,0);assert.equal((await later()).upcoming.length,0);
});
test('a successful live fetch persists and remains available after a restart and remote failure',async()=>{
 let document=null;const storage={read:async()=>document,write:async value=>{document=structuredClone(value);}};
 const live=createScoresService({storage,loadLive:async()=>html,now});assert.equal((await live()).source,'live');
 const blocked=createScoresService({storage,loadLive:async()=>{throw Error('Network blocked');},now});
 const result=await blocked();assert.equal(result.scores.length,12);assert.equal(result.source,'live');assert.match(result.warning,/could not be refreshed/);
});
test('failed import persistence keeps previous results; failed live persistence is visible',async()=>{
 const storage={read:async()=>null,write:async()=>{throw Error('Storage offline');}};
 const service=createScoresService({storage,mode:'snapshot',now});
 await assert.rejects(service.importHtml(html),/previous results were kept/);
 assert.equal((await service()).source,'snapshot');
 const live=createScoresService({storage,now,loadLive:async()=>html});assert.match((await live()).storageWarning,/could not be saved/);
});
test('Neon score storage uses a separate table and survives a new store instance',async()=>{
 let document=null;
 const sql=async(parts,...values)=>{const query=parts.join('?');assert(query.includes('parkdale_scores'));assert(!query.includes('parkdale_schedules'));if(query.startsWith('CREATE'))return [];if(query.startsWith('SELECT'))return document?[{payload:structuredClone(document)}]:[];document=JSON.parse(values[0]);return [];};
 const store=createScoresStore({sql});assert.equal(await store.read(),null);
 await store.write({source:'import',games:[],importedAt:now().toISOString(),fetchedAt:null});
 const restarted=createScoresStore({sql});assert.equal((await restarted.read()).source,'import');
});
test('an in-flight older refresh cannot replace a newly imported page or its confirmation',async()=>{
 let release,document=null;
 const recent=html.replaceAll('November','December').replaceAll('October','November');
 const storage={read:async()=>null,write:async value=>{document=structuredClone(value);}};
 const service=createScoresService({storage,now:()=>new Date('2026-11-26T12:00:00-05:00'),loadLive:()=>new Promise(resolve=>{release=resolve;})});
 const refresh=service();await new Promise(setImmediate);
 const imported=await service.importHtml(recent);
 assert.equal(imported.source,'import');assert(imported.scores.length>0);assert.equal(imported.coverage.lastDate,'2026-12-02');
 release(html);await refresh;
 const result=await service();assert.equal(result.source,'import');assert.equal(result.scores.length,imported.scores.length);assert.equal(document.source,'import');
});
test('a refresh write already in progress completes before the import is persisted',async()=>{
 let release,document=null,writes=0;
 const storage={read:async()=>null,write:async value=>{if(++writes===1)await new Promise(resolve=>{release=resolve;});document=structuredClone(value);}};
 const service=createScoresService({storage,now,loadLive:async()=>html});
 const refresh=service();while(!release)await new Promise(setImmediate);
 const imported=service.importHtml(html);release();await refresh;await imported;
 assert.equal(document.source,'import');assert.equal((await service()).source,'import');
});
test('imports are not overwritten by a new forced refresh during their database write',async()=>{
 let release,calls=0;
 const storage={read:async()=>null,write:async()=>new Promise(resolve=>{release=resolve;})};
 const service=createScoresService({storage,now,loadLive:async()=>{calls++;return html;}});
 const imported=service.importHtml(html);while(!release)await new Promise(setImmediate);
 await service({force:true});assert.equal(calls,0);release();await imported;assert.equal((await service()).source,'import');
});
