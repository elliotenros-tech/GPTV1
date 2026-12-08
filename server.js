require('./lib/load-env');
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { createScheduleStore } = require('./lib/schedules');
const { createDatabaseScheduleStore } = require('./lib/database-schedules');
if(process.env.NODE_ENV==='production'&&(!process.env.ATHLETICS_EDITOR_CODE||(!process.env.DATABASE_URL&&!process.env.SCHEDULES_FILE)))throw Error('Production requires ATHLETICS_EDITOR_CODE and persistent schedule storage (DATABASE_URL or SCHEDULES_FILE).');
if(process.env.NODE_ENV==='production'&&!process.env.DATABASE_URL&&!process.env.ACCOUNTS_FILE)throw Error('Accounts require DATABASE_URL or persistent ACCOUNTS_FILE storage in production.');
const schedules = process.env.DATABASE_URL ? createDatabaseScheduleStore() : createScheduleStore();
const {createNeonServices}=require('./lib/neon-services');
const neonServices=createNeonServices();
const editorCode = process.env.ATHLETICS_EDITOR_CODE || crypto.randomBytes(12).toString('base64url');
if(editorCode.length<12)throw Error('ATHLETICS_EDITOR_CODE must be at least 12 characters.');
function isEditor(req) {
  const provided=Buffer.from(req.headers.authorization || '');
  const expected=Buffer.from('Bearer '+editorCode);
  return provided.length===expected.length && crypto.timingSafeEqual(provided,expected);
}
function json(res,status,data) {
  res.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'});
  res.end(JSON.stringify(data));
}
async function readBody(req) {
  let body='';
  for await(const chunk of req){body+=chunk;if(Buffer.byteLength(body)>2000000)throw Object.assign(Error('Request too large.'),{status:413});}
  try{return JSON.parse(body);}catch{throw Object.assign(Error('Invalid form data.'),{status:400});}
}
const { createScoresService } = require('./lib/scores-service');
const getScores = createScoresService({storage:require('./lib/scores-store').createScoresStore()});
const {createReminderService,validateSubscription}=require('./lib/reminders');
const reminders=createReminderService();
const pushRates=new Map();
function validCron(req){const a=Buffer.from(req.headers.authorization||''),b=Buffer.from('Bearer '+(process.env.NOTIFICATIONS_CRON_SECRET||''));return Boolean(process.env.NOTIFICATIONS_CRON_SECRET)&&a.length===b.length&&crypto.timingSafeEqual(a,b);}
let dispatchRunning=false;
const accounts=require('./lib/accounts').createAccounts();
const authRates=new Map();
const root = path.join(__dirname, 'public');
http.createServer(async (req,res) => {
 try {
  const pathname = new URL(req.url, 'http://localhost').pathname;
  if(pathname.startsWith('/api/auth/')){
    if(req.method==='GET'&&pathname==='/api/auth/me')return json(res,200,{username:await accounts.user(req)});
    if(req.method!=='POST')return json(res,405,{error:'Method not allowed.'});
    if(req.headers['sec-fetch-site']==='cross-site'||(req.headers.origin&&new URL(req.headers.origin).host!==req.headers.host))return json(res,403,{error:'Open this website to sign in.'});
    const ip=req.socket.remoteAddress,minute=Math.floor(Date.now()/60000),previous=authRates.get(ip);
    if(previous?.minute===minute&&previous.count>=30)return json(res,429,{error:'Too many attempts. Wait a minute and retry.'});
    if(authRates.size>10000)authRates.clear();authRates.set(ip,{minute,count:previous?.minute===minute?previous.count+1:1});
    try{
      if(pathname==='/api/auth/logout'){res.setHeader('Set-Cookie',await accounts.logout(req));return json(res,200,{ok:true});}
      if(!['/api/auth/login','/api/auth/register'].includes(pathname))return json(res,404,{error:'Not found.'});
      const result=await accounts.authenticate(await readBody(req),pathname.endsWith('/register'));
      res.setHeader('Set-Cookie',result.cookie);return json(res,200,{username:result.username});
    }catch(error){return json(res,error.status||503,{error:error.status?error.message:'Sign-in is temporarily unavailable. Please try again.'});}
  }
  const publicPaths=new Set(['/login','/login.html','/api/health','/api/notifications/dispatch','/sw.js','/manifest.webmanifest','/offline.html']);
  const extension=path.extname(pathname);
  const publicAsset=['.js','.css','.png','.woff2'].includes(extension)&&!pathname.startsWith('/api/');
  if(!publicPaths.has(pathname)&&!publicAsset){
    const signedIn=await accounts.user(req);
    if(!signedIn){
      if(pathname.startsWith('/api/'))return json(res,401,{error:'Please log in to continue.'});
      res.writeHead(303,{Location:'/login','Cache-Control':'no-store'});return res.end();
    }
    if(req.method!=='GET'&&(req.headers['sec-fetch-site']==='cross-site'||(req.headers.origin&&new URL(req.headers.origin).host!==req.headers.host)))return json(res,403,{error:'Open the app to make changes.'});
  }
  if(pathname==='/api/notifications/config')return json(res,200,{enabled:reminders.enabled,publicKey:reminders.enabled?reminders.publicKey:null});
  if(pathname==='/api/notifications/dispatch'){
    if(req.method!=='POST')return json(res,405,{error:'Method not allowed.'});
    if(!validCron(req))return json(res,401,{error:'Scheduler access required.'});
    if(!reminders.enabled)return json(res,503,{error:'Notifications are not configured.'});
    if(dispatchRunning)return json(res,409,{error:'A reminder check is already running.'});
    dispatchRunning=true;
    try{return json(res,200,await reminders.dispatch(await schedules.read()));}
    catch{return json(res,503,{error:'Reminder check failed. Retry on the next check.'});}
    finally{dispatchRunning=false;}
  }
  if(pathname==='/api/notifications/subscription'||pathname==='/api/notifications/test'){
    if(pathname.endsWith('/test')&&req.method!=='POST')return json(res,405,{error:'Method not allowed.'});
    if(!['POST','DELETE'].includes(req.method))return json(res,405,{error:'Method not allowed.'});
    if(!reminders.enabled)return json(res,503,{error:'Reminders are not enabled by the school yet.'});
    // Reject cross-site browser writes. No subscription endpoints are exposed publicly.
    if(req.headers['sec-fetch-site']==='cross-site')return json(res,403,{error:'Open the app to change reminders.'});
    const ip=req.socket.remoteAddress,minute=Math.floor(Date.now()/60000),entry=pushRates.get(ip);
    if(entry?.minute===minute&&entry.count>=120)return json(res,429,{error:'Please wait a minute and try again.'});
    if(pushRates.size>10000)pushRates.clear();pushRates.set(ip,{minute,count:entry?.minute===minute?entry.count+1:1});
    try{let subscription;try{subscription=validateSubscription(await readBody(req));}catch{return json(res,400,{error:'Invalid push subscription. Try enabling reminders again.'});}
      if(pathname.endsWith('/test'))return json(res,200,await reminders.testDevice(subscription));
      if(req.method==='DELETE')await reminders.remove(subscription);else await reminders.save(subscription);
      return json(res,200,{ok:true});
    }catch(error){return json(res,error.status||503,{error:error.status?error.message:'Could not save reminder settings. Please retry.'});}
  }
  if(pathname==='/api/editor/scores-refresh'){
    if(req.method!=='POST')return json(res,405,{error:'Method not allowed.'});
    if(!isEditor(req))return json(res,401,{error:'Editor access required.'});
    try{return json(res,200,await getScores({force:true}));}
    catch{return json(res,503,{error:'The live check could not finish. Please retry.'});}
  }
  if(pathname==='/api/editor/scores-import'){
    if(req.method!=='POST')return json(res,405,{error:'Method not allowed.'});
    if(!isEditor(req))return json(res,401,{error:'Editor access required.'});
    try{const body=await readBody(req);return json(res,200,await getScores.importHtml(body?.html));}
    catch(error){return json(res,error.status||503,{error:error.status?error.message:'Scores could not be imported. Please try again.'});}
  }
  if(pathname==='/api/health'){
    try{await schedules.read();return json(res,200,{status:'ok'});}catch{return json(res,503,{status:'unavailable'});}
  }
  if(pathname==='/api/editor/session'){
    if(req.method!=='POST')return json(res,405,{error:'Method not allowed.'});
    return isEditor(req)?json(res,200,{ok:true}):json(res,401,{error:'Incorrect editor access code.'});
  }
  if(pathname==='/api/editor/tryout-draft'){
    if(req.method!=='POST')return json(res,405,{error:'Method not allowed.'});
    if(!isEditor(req))return json(res,401,{error:'Editor access required.'});
    try{return json(res,200,{text:await neonServices.draftTryout(await readBody(req))});}
    catch(error){return json(res,error.status||503,{error:error.status?error.message:'AI drafting is temporarily unavailable.'});}
  }
  if(pathname==='/api/schedules/live'){
    if(req.method!=='GET')return json(res,405,{error:'Method not allowed.'});
    try{await schedules.read();return json(res,200,await neonServices.sealSchedules());}
    catch{return json(res,503,{error:'Live schedule updates are unavailable. Scheduled refresh remains active.'});}
  }
  if(pathname==='/api/schedules'){
    try{
      if(req.method==='GET')return json(res,200,await schedules.read());
      if(req.method!=='POST')return json(res,405,{error:'Method not allowed.'});
      if(!isEditor(req))return json(res,401,{error:'Editor access expired. Unlock with the current editor code.'});
      const body=await readBody(req);
      if(!body||typeof body!=='object')return json(res,400,{error:'Invalid form data.'});
      return json(res,200,await schedules.change(body));
    }catch(error){return json(res,error.status||500,{error:error.status?error.message:'Schedules could not be saved or loaded. Please try again.'});}
  }
  if (pathname === '/api/games') {
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Cache-Control', 'no-store');
    try { return res.end(JSON.stringify(await getScores({force:new URL(req.url,'http://localhost').searchParams.get('refresh')==='1'}))); }
    catch { res.writeHead(503); return res.end(JSON.stringify({error:'Game information is temporarily unavailable.'})); }
  }
  const file = path.join(root, pathname === '/login' ? 'login.html' : pathname === '/' ? 'index.html' : pathname === '/manage' ? 'manage.html' : pathname);
  if (!file.startsWith(root + path.sep)) { res.writeHead(403); return res.end(); }
  fs.readFile(file, (err,data) => {
    if(err) { res.writeHead(404); return res.end('Not found'); }
    res.setHeader('Content-Type', {'.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.js':'text/javascript; charset=utf-8','.png':'image/png','.pdf':'application/pdf','.woff2':'font/woff2','.webmanifest':'application/manifest+json; charset=utf-8'}[path.extname(file)] || 'application/octet-stream');
    if(path.extname(file)==='.html')res.setHeader('Cache-Control','no-store');
    else if(['.js','.css','.webmanifest'].includes(path.extname(file)))res.setHeader('Cache-Control','no-cache');
    res.end(data);
  });
 }catch{if(!res.headersSent)return json(res,503,{error:'The app is temporarily unavailable. Please retry.'});res.end();}
}).listen(process.env.PORT || 3000, '0.0.0.0', () => {
  console.log('Parkdale Athletics running on port ' + (process.env.PORT || 3000));
  if(!process.env.ATHLETICS_EDITOR_CODE)console.log('Editor access code: ' + editorCode);
  else console.log('Editor access uses the configured ATHLETICS_EDITOR_CODE.');
});
