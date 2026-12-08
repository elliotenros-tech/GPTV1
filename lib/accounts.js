const crypto=require('node:crypto');
const {promisify}=require('node:util');
const fs=require('node:fs/promises');
const scrypt=promisify(crypto.scrypt);
const hash=value=>crypto.createHash('sha256').update(value).digest('hex');
const fail=(message,status=400)=>Object.assign(Error(message),{status});
function equal(a,b){const x=Buffer.from(String(a)),y=Buffer.from(String(b));return x.length===y.length&&crypto.timingSafeEqual(x,y);}
function username(value){if(typeof value!=='string'||! /^[a-zA-Z0-9_.-]{3,32}$/.test(value))throw fail('Use a username of 3–32 letters, numbers, dots, underscores or hyphens.');return value.toLowerCase();}
async function passwordHash(password,salt=crypto.randomBytes(16).toString('hex')){
 if(typeof password!=='string'||password.length<10||password.length>128)throw fail('Use a password between 10 and 128 characters.');
 return salt+':'+(await scrypt(password,salt,64)).toString('hex');
}
async function verify(password,stored){try{const [salt]=stored.split(':');return equal(await passwordHash(password,salt),stored);}catch{return false;}}
function createAccountStore({sql,file=process.env.ACCOUNTS_FILE||'/tmp/parkdale-accounts.json'}={}){
 let initialized,queue=Promise.resolve();
 const database=Boolean(sql||process.env.DATABASE_URL);
 async function init(){if(database)return initialized??=(async()=>{
  sql??=require('./neon-sql').createSql();
  await sql`CREATE TABLE IF NOT EXISTS parkdale_accounts (username text PRIMARY KEY, password_hash text NOT NULL, created_at timestamptz NOT NULL DEFAULT now())`;
  await sql`CREATE TABLE IF NOT EXISTS parkdale_sessions (token_hash text PRIMARY KEY, username text NOT NULL REFERENCES parkdale_accounts(username) ON DELETE CASCADE, expires_at timestamptz NOT NULL)`;
 })().catch(e=>{initialized=null;throw e;});}
 async function local(change){const task=queue.then(async()=>{let data;try{data=JSON.parse(await fs.readFile(file,'utf8'));}catch(e){if(e.code!=='ENOENT')throw e;data={users:{},sessions:{}};}
  const result=change(data);if(result.write){await fs.writeFile(file+'.tmp',JSON.stringify(data),{mode:0o600});await fs.rename(file+'.tmp',file);}return result.value;});queue=task.catch(()=>{});return task;}
 return {
  async create(name,password){await init();if(database){const rows=await sql`INSERT INTO parkdale_accounts (username,password_hash) VALUES (${name},${password}) ON CONFLICT DO NOTHING RETURNING username`;return Boolean(rows.length);}return local(d=>{if(Object.hasOwn(d.users,name))return {value:false};Object.defineProperty(d.users,name,{value:password,enumerable:true,writable:true,configurable:true});return {write:true,value:true};});},
  async find(name){await init();if(database)return (await sql`SELECT password_hash FROM parkdale_accounts WHERE username=${name}`)[0]?.password_hash;return local(d=>({value:Object.hasOwn(d.users,name)?d.users[name]:null}));},
  async session(token,name,expires){await init();if(database){await sql`DELETE FROM parkdale_sessions WHERE expires_at < now()`;await sql`INSERT INTO parkdale_sessions (token_hash,username,expires_at) VALUES (${hash(token)},${name},${expires})`;return;}return local(d=>{for(const key of Object.keys(d.sessions))if(d.sessions[key].expires<Date.now())delete d.sessions[key];d.sessions[hash(token)]={name,expires:+new Date(expires)};return {write:true};});},
  async lookup(token){if(!token)return null;await init();if(database)return (await sql`SELECT username FROM parkdale_sessions WHERE token_hash=${hash(token)} AND expires_at > now()`)[0]?.username||null;return local(d=>{const row=d.sessions[hash(token)];return {value:row?.expires>Date.now()?row.name:null};});},
  async reset(name,password){await init();if(database){const rows=await sql`UPDATE parkdale_accounts SET password_hash=${password} WHERE username=${name} RETURNING username`;if(!rows.length)return false;await sql`DELETE FROM parkdale_sessions WHERE username=${name}`;return true;}return local(d=>{if(!Object.hasOwn(d.users,name))return {value:false};d.users[name]=password;for(const key of Object.keys(d.sessions))if(d.sessions[key].name===name)delete d.sessions[key];return {write:true,value:true};});},
  async revoke(token){await init();if(database){await sql`DELETE FROM parkdale_sessions WHERE token_hash=${hash(token)}`;return;}return local(d=>{delete d.sessions[hash(token)];return {write:true};});}
 };
}
function createAccounts({store=createAccountStore(),code=process.env.ATHLETICS_SIGNUP_CODE||'',production=process.env.NODE_ENV==='production'}={}){
 const cookieName=production?'__Host-parkdale-session':'parkdale-session';
 function token(req){return (req.headers.cookie||'').split(';').map(s=>s.trim()).find(s=>s.startsWith(cookieName+'='))?.slice(cookieName.length+1)||'';}
 function cookie(value,age=2592000){return `${cookieName}=${value}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${age}${production?'; Secure':''}`;}
 async function loginSession(name){const value=crypto.randomBytes(32).toString('base64url');await store.session(value,name,new Date(Date.now()+2592000000).toISOString());return {username:name,cookie:cookie(value)};}
 // Bound concurrent password work; do not allow unbounded scrypt allocations.
 let active=0;
 async function authenticate(input,register=false){
  if(active>=4)throw fail('Sign-in is busy. Please try again shortly.',429);active++;
  try{
   if(register&&code.length<12)throw fail('Account creation is not configured yet. Ask the school administrator.',503);
   if(register&&!equal(input?.accessCode||'',code))throw fail('The account access code is incorrect.',403);
   const name=username(input?.username);
   if(register){const hashed=await passwordHash(input.password);if(!await store.create(name,hashed))throw fail('That username is unavailable. Choose another.',409);}
   else{const stored=await store.find(name);const ok=await verify(input.password,stored||'00000000000000000000000000000000:'+ '0'.repeat(128));if(!stored||!ok)throw fail('Incorrect username or password.',401);}
   return loginSession(name);
  }finally{active--;}
 }
 return {authenticate,user:req=>store.lookup(token(req)),logout:async req=>{await store.revoke(token(req));return cookie('',0);}};
}
module.exports={createAccounts,createAccountStore,passwordHash,verify,username};
