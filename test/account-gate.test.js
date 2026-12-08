const {test}=require('node:test');const assert=require('node:assert/strict');const {spawn}=require('node:child_process');const net=require('node:net');const fs=require('node:fs/promises');const os=require('node:os');const path=require('node:path');
test('HTTP account gate protects app and API while preserving secret-authenticated cron',async t=>{
 const dir=await fs.mkdtemp(path.join(os.tmpdir(),'parkdale-gate-'));
 const listener=net.createServer();await new Promise(r=>listener.listen(0,'127.0.0.1',r));const port=listener.address().port;await new Promise(r=>listener.close(r));
 const child=spawn(process.execPath,['server.js'],{cwd:path.join(__dirname,'..'),env:{...process.env,DATABASE_URL:'',NODE_ENV:'development',PORT:String(port),TDSB_MODE:'snapshot',ACCOUNTS_FILE:path.join(dir,'accounts.json'),SCHEDULES_FILE:path.join(dir,'schedules.json'),ATHLETICS_SIGNUP_CODE:'test-school-invite-code',ATHLETICS_EDITOR_CODE:'test-editor-separate-code',NOTIFICATIONS_CRON_SECRET:'test-cron-separate-secret'},stdio:'ignore'});
 t.after(async()=>{child.kill();await fs.rm(dir,{recursive:true,force:true});});
 const root='http://127.0.0.1:'+port;
 let ready=false;for(let i=0;i<50;i++){try{if((await fetch(root+'/api/health')).ok){ready=true;break;}}catch{}await new Promise(r=>setTimeout(r,100));}assert(ready);
 for(const url of ['/','/index.html','/manage','/manage.html']){const r=await fetch(root+url,{redirect:'manual'});assert.equal(r.status,303);assert.equal(r.headers.get('location'),'/login');}
 for(const url of ['/api/schedules','/api/games','/api/schedules/live','/api/notifications/config'])assert.equal((await fetch(root+url)).status,401);
 assert.equal((await fetch(root+'/api/notifications/dispatch',{method:'POST'})).status,401);
 assert.equal((await fetch(root+'/api/notifications/dispatch',{method:'POST',headers:{Authorization:'Bearer test-cron-separate-secret'}})).status,503); // disabled push configuration, not a browser-login rejection
 const post=(url,body,headers={})=>fetch(root+url,{method:'POST',headers:{'Content-Type':'application/json',...headers},body:JSON.stringify(body)});
 const input={username:'student',password:'test-password-123',accessCode:'test-school-invite-code'};
 assert.equal((await post('/api/auth/register',input,{Origin:'https://other.example'})).status,403);
 assert.equal((await post('/api/auth/register',{...input,accessCode:'wrong'})).status,403);
 const registration=await post('/api/auth/register',input);assert.equal(registration.status,200);const cookie=registration.headers.get('set-cookie').split(';')[0];
 assert.equal((await fetch(root+'/api/schedules',{headers:{cookie}})).status,200);
 const page=await fetch(root+'/',{headers:{cookie}});assert.equal(page.status,200);assert.equal(page.headers.get('cache-control'),'no-store');
 assert.equal((await post('/api/editor/session',{}, {cookie})).status,401);
 assert.equal((await post('/api/auth/logout',{}, {cookie})).status,200);
 assert.equal((await fetch(root+'/api/schedules',{headers:{cookie}})).status,401);
});
