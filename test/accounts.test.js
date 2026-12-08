const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const os=require('node:os');
const path=require('node:path');
const {createAccountStore,createAccounts,passwordHash,verify}=require('../lib/accounts');
const code='test-school-invite-code',password='test-only-password-123';
test('passwords use salted hashes and reject invalid credentials',async()=>{
 const a=await passwordHash(password),b=await passwordHash(password);assert.notEqual(a,b);assert(!a.includes(password));assert(await verify(password,a));assert(!await verify('wrong-password',a));await assert.rejects(()=>passwordHash('short'));
});
test('access-code registration, persisted sessions, logout and username normalization',async t=>{
 const dir=await fs.mkdtemp(path.join(os.tmpdir(),'parkdale-auth-'));t.after(()=>fs.rm(dir,{recursive:true,force:true}));const file=path.join(dir,'accounts.json');
 const accounts=createAccounts({store:createAccountStore({file}),code,production:false});
 await assert.rejects(()=>accounts.authenticate({username:'student',password,accessCode:'wrong'},true),/access code/);
 const result=await accounts.authenticate({username:'Student',password,accessCode:code},true);assert.equal(result.username,'student');assert.match(result.cookie,/HttpOnly; SameSite=Lax/);
 const req={headers:{cookie:result.cookie.split(';')[0]}};
 assert.equal(await accounts.user(req),'student');
 const restarted=createAccounts({store:createAccountStore({file}),code,production:false});assert.equal(await restarted.user(req),'student');
 await assert.rejects(()=>restarted.authenticate({username:'student',password,accessCode:code},true),/unavailable/);
 await assert.rejects(()=>restarted.authenticate({username:'student',password:'wrong-password'}),/Incorrect/);
 await assert.rejects(()=>restarted.authenticate({username:'missing',password}),/Incorrect/);
 assert.equal((await restarted.authenticate({username:'STUDENT',password})).username,'student');
 await restarted.logout(req);assert.equal(await restarted.user(req),null);
 const raw=await fs.readFile(file,'utf8');assert(!raw.includes(password));assert(!raw.includes(result.cookie.split('=')[1].split(';')[0]));
});
test('production cookies are Secure and account creation fails closed without an invite code',async t=>{
 const dir=await fs.mkdtemp(path.join(os.tmpdir(),'parkdale-cookie-'));t.after(()=>fs.rm(dir,{recursive:true,force:true}));const store=createAccountStore({file:path.join(dir,'accounts.json')});
 await assert.rejects(()=>createAccounts({store,code:''}).authenticate({username:'student',password,accessCode:''},true),/not configured/);
 const result=await createAccounts({store,code,production:true}).authenticate({username:'student',password,accessCode:code},true);assert.match(result.cookie,/^__Host-parkdale-session=/);assert.match(result.cookie,/; Secure$/);
});

test('administrator password reset revokes old sessions and permits the replacement password',async t=>{
 const dir=await fs.mkdtemp(path.join(os.tmpdir(),'parkdale-reset-'));t.after(()=>fs.rm(dir,{recursive:true,force:true}));const store=createAccountStore({file:path.join(dir,'accounts.json')}),accounts=createAccounts({store,code,production:false});
 const signed=await accounts.authenticate({username:'student',password,accessCode:code},true),req={headers:{cookie:signed.cookie.split(';')[0]}};
 assert(await store.reset('student',await passwordHash('replacement-password-123')));assert.equal(await accounts.user(req),null);await assert.rejects(()=>accounts.authenticate({username:'student',password}),/Incorrect/);assert.equal((await accounts.authenticate({username:'student',password:'replacement-password-123'})).username,'student');
});
