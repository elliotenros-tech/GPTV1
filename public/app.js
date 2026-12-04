let schedules = null, schedulesError = false;
const requestedView=new URLSearchParams(location.search).get('view');
let tab=['intramurals','tryouts','scores'].includes(requestedView)?requestedView:'intramurals'; let filter = 'All sports';
let gameFeed = null, gamesLoading = false, gamesError = false, gamesLoadedAt = 0;
const content = document.querySelector('#content');
const escapeText = value => String(value ?? '').replace(/[&<>"']/g, char => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
const gameDate = date => new Intl.DateTimeFormat('en-CA',{month:'short',day:'numeric',year:'numeric',timeZone:'America/Toronto'}).format(new Date(date+'T12:00:00Z'));
function renderGames() {
 const notice='<section class="scores-notice" aria-label="Score updates"><strong>Live score updates are temporarily paused.</strong><p>Saved scores and game schedules may be out of date. <a href="https://www.tdsb.on.ca/sports/sportsresults/Mode/Schedule/ShowAll/1/EducationUnitId/5550" target="_blank" rel="noopener noreferrer">Check the official TDSB schedule</a> for the latest information.</p></section>';

 if(!gameFeed)return notice+`<div class="games-loading"><p>${gamesError?'Games couldn’t be loaded. Please try again.':'Loading games…'}</p>${gamesError?'<button id="retry-games" type="button" class="refresh-games">Try again</button>':''}</div>`;
 const saved=gameFeed.source!=='live'||Boolean(gameFeed.warning)||gamesError;
 const source=saved?'Saved TDSB schedule':'TDSB schedule';
 return notice+renderGameHub()+`<p class="game-source">${source} · <a href="https://www.tdsb.on.ca/sports/sportsresults/Mode/Schedule/ShowAll/1/EducationUnitId/5550" target="_blank" rel="noopener noreferrer">Official TDSB page</a></p>`+(gameFeed.storageWarning?`<p class="game-source">${escapeText(gameFeed.storageWarning)}</p>`:'');
}

async function loadGames(force = false, manual = false) {
 if (gamesLoading || (!force && gameFeed && Date.now()-gamesLoadedAt<60000)) return;
 const firstLoad=!gameFeed;
 gamesLoading=true; gamesError=false; if(tab==='scores')render();
 try {
  const response=await fetch('/api/games'+(manual?'?refresh=1':''),{signal:AbortSignal.timeout(20000)});
  if(!response.ok)throw new Error('Games unavailable');
  const data=await response.json();
  if(!Array.isArray(data.scores)||!Array.isArray(data.upcoming)||!Array.isArray(data.games)||!data.overview)throw new Error('Invalid games');
  gameFeed=data;gamesLoadedAt=Date.now();
 } catch { gamesError=true; }
 finally { gamesLoading=false;if(tab==='scores')render(firstLoad); }
}
function animateContent(){
 if(matchMedia('(prefers-reduced-motion: reduce)').matches||typeof content.animate!=='function')return;
 const cards=[];
 for(const node of content.querySelectorAll('.schedule-row,.game-feature,.agenda-game,.games-empty')){const rect=node.getBoundingClientRect();if(rect.top>=innerHeight)break;if(rect.bottom>0)cards.push(node);if(cards.length===6)break;}
 for(const [index,node]of cards.entries())node.animate([{opacity:0,transform:'translateY(6px)'},{opacity:1,transform:'translateY(0)'}],{duration:matchMedia('(max-width: 760px)').matches?160:220,delay:Math.min(index*15,60),easing:'cubic-bezier(.2,.8,.2,1)',fill:'backwards'});
}
function render(animate=false) {
 const titles = {intramurals:'Events',tryouts:'Tryouts',scores:'Scores & games'};
 const entries=schedules?.[tab] || [];
 content.innerHTML = `<div class="content-heading"><h2>${titles[tab]}</h2>${tab!=='scores'?`<label class="filter"><span class="sr-only">Filter by sport</span><select id="sport-filter"><option>All sports</option>${[...new Set(entries.map(x=>x.sport))].sort().map(s=>`<option ${s===filter?'selected':''}>${escapeText(s)}</option>`).join('')}</select></label>`:''}</div>`;
 if(tab!=='scores'&&schedules&&schedulesError)content.innerHTML+='<div class="sample-notice">Couldn’t refresh schedules. Showing the last loaded version.</div>';
 if(tab==='scores') {
  content.innerHTML += renderGames();
 } else if(!schedules) {
  content.innerHTML += `<div class="feed-status"><p>${schedulesError?'Schedules couldn’t be loaded.':'Loading schedules…'}</p>${schedulesError?'<button class="refresh-games" id="retry-schedules">Try again</button>':''}</div>`;
 } else {
  const items=entries.filter(x=>filter==='All sports'||x.sport===filter).sort((a,b)=>String(a.date||'9999').localeCompare(String(b.date||'9999'))||String(a.start??'').localeCompare(String(b.start??'')));
  if(entries.some(x=>x.sample))content.innerHTML+=`<div class="sample-notice">${tab==='intramurals'?'Sample events are marked below.':'Sample tryouts are marked below.'}</div>`;
  content.innerHTML+=`<div class="schedule-meta"><span>${items.length} ${tab==='tryouts'?'TRYOUTS':'EVENTS'}</span><span>Toronto time</span></div>${items.length?`<div class="schedule">${items.map(x=>{
   const date=x.date?new Date(x.date+'T12:00:00Z'):null;
   const day=date?new Intl.DateTimeFormat('en-CA',{weekday:'short',timeZone:'America/Toronto'}).format(date).toUpperCase():'';
   return `<article class="schedule-row ${x.informationOnly?'information-post':''}"><div class="schedule-main"><div class="date">${date?`<span>${day}</span><strong>${date.getUTCDate()}</strong>`:''}</div><div class="sport-info"><h3>${eventIcons[x.icon]?`<span class="event-symbol" role="img" aria-label="${escapeText(eventIcons[x.icon][1])}">${eventIcons[x.icon][0]}</span>`:''}${escapeText(x.sport)}</h3><p>${escapeText(tab==='tryouts'?x.level:x.detail)}</p>${x.sample?'<small class="sample-tag">Sample</small>':''}</div><div class="time">${x.informationOnly?'':`<div>${displayTime(x.start)?`<small class="field-label">Time</small>${displayTime(x.start)}${displayTime(x.end)?` – ${displayTime(x.end)}`:''}`:''}<small class="field-label">${x.endDate&&x.endDate!==x.date?'Dates':'Date'}</small><span>${gameDate(x.date)}${x.endDate&&x.endDate!==x.date?` – ${gameDate(x.endDate)}`:''}</span></div>`}</div><div class="place"><div>${x.place?'<small class="field-label">Location</small>':''}${escapeText(x.place)}${tab==='tryouts'&&x.teacher?`<small>Teacher: ${escapeText(x.teacher)}</small>`:''}</div></div><span class="badge">${x.informationOnly?'Information':tab==='tryouts'?'Tryout':'Event'}</span></div>${((tab==='tryouts'&&x.classroomCode)||x.information)?`<div class="tryout-information">${tab==='tryouts'&&x.classroomCode?`<div class="classroom-code"><span>Google Classroom</span><code>${escapeText(x.classroomCode)}</code></div>`:''}${x.information?`<p>${escapeText(x.information)}</p>`:''}</div>`:''}</article>`;
  }).join('')}</div>`:'<p class="games-empty">No '+(tab==='tryouts'?'tryouts':'events')+' posted'+(filter!=='All sports'?' for this sport':'')+'.</p>'}`;
 }
 if(tab==='scores'&&gameFeed)bindGameHub();
 document.querySelector('#retry-schedules')?.addEventListener('click',loadSchedules);
 document.querySelector('#retry-games')?.addEventListener('click',()=>loadGames(true,true));
 document.querySelector('#sport-filter')?.addEventListener('change',e=>{filter=e.target.value;render(true)});
 if(animate)animateContent();
}
function displayTime(time){if(typeof time!=='string'||!/^([01]\d|2[0-3]):[0-5]\d$/.test(time))return '';const [hours,minutes]=time.split(':').map(Number);return `${hours%12||12}:${String(minutes).padStart(2,'0')} ${hours>=12?'PM':'AM'}`;}
async function loadSchedules(){
 try{const response=await fetch('/api/schedules',{cache:'no-store'});if(!response.ok)throw Error('Unavailable');schedules=await response.json();schedulesError=false;if(tab!=='scores'&&filter!=='All sports'&&!schedules[tab].some(x=>x.sport===filter))filter='All sports';}
 catch{schedulesError=true;}
 if(tab!=='scores')render();
}
function setTab(next){const changed=tab!==next;tab=next;filter='All sports';document.querySelectorAll('[data-tab]').forEach(x=>{x.classList.toggle('active',x.dataset.tab===tab);if(x.dataset.tab===tab)x.setAttribute('aria-current','true');else x.removeAttribute('aria-current');});render(changed);if(next==='scores')loadGames(true);if(innerWidth<760){document.body.classList.remove('mobile-open');syncSidebar();document.querySelector('#menu-toggle').focus();}}
document.querySelectorAll('[data-tab]').forEach(x=>x.addEventListener('click',()=>setTab(x.dataset.tab)));
function syncSidebar(){const expanded=innerWidth<760?document.body.classList.contains('mobile-open'):!document.body.classList.contains('sidebar-collapsed');document.querySelector('#sidebar').inert=!expanded;document.querySelector('#menu-toggle').setAttribute('aria-expanded',String(expanded));}
document.querySelector('#menu-toggle').addEventListener('click',()=>{document.body.classList.toggle(innerWidth<760?'mobile-open':'sidebar-collapsed');syncSidebar();});
window.addEventListener('resize',syncSidebar);
syncSidebar();
render();
loadSchedules();
if(tab==='scores')setTab('scores');
window.addEventListener('focus',()=>{loadSchedules();if(tab==='scores')loadGames(true);});
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible'&&tab==='scores')loadGames(true);});
window.addEventListener('pageshow',event=>{if(event.persisted&&tab==='scores')loadGames(true);});
if(typeof BroadcastChannel!=='undefined'){const scoreUpdates=new BroadcastChannel('parkdale-scores');scoreUpdates.addEventListener('message',event=>{if(event.data==='updated'){gamesLoadedAt=0;if(tab==='scores')loadGames(true);}});}
setInterval(()=>{if(tab!=='scores')loadSchedules();},60000);
setInterval(()=>{if(tab==='scores')loadGames(true);},15*60*1000);

window.addEventListener('parkdale:schedules',event=>{const data=event.detail;if(!Array.isArray(data?.intramurals)||!Array.isArray(data?.tryouts))return;if(schedules&&data.revision<=schedules.revision)return;schedules=data;schedulesError=false;if(tab!=='scores')render();});
