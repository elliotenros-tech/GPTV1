let calendarMonth=null,calendarDay=null,calendarUserChosen=false,calendarSignature=null;
const dateLabel=date=>new Intl.DateTimeFormat('en-CA',{weekday:'short',month:'short',day:'numeric',year:'numeric',timeZone:'UTC'}).format(new Date(date+'T12:00:00Z'));
const venueBadge=game=>`<span class="venue-badge ${game.isHome?'venue-home':''}">${game.isHome?'Home game':game.venueType==='unknown'?'Venue TBC':'Off campus'}</span>`;
function gameActions(game){return `<div class="game-actions"><button type="button" class="refresh-games" data-show-game="${escapeText(game.date)}">View in calendar</button>${game.mapQuery?`<button type="button" class="map-button" data-map-game="${game.id}">View map</button>`:''}</div>`;}
function featureCard(game,next=false){
 if(!game){
  const dates=(gameFeed.games||[]).map(item=>item.date).filter(Boolean).sort();
  const lastDate=dates.at(-1);
  return `<article class="game-feature game-feature-empty"><div class="feature-label">${next?'UP NEXT':'MOST RECENT GAME'}</div><h3>${next?'No upcoming game listed':'No past game recorded'}</h3><p class="game-muted">${next?'The saved TDSB schedule has no upcoming Parkdale games. A new date has not been confirmed in this app.':'Import a schedule to see the most recent game.'}</p>${next&&lastDate?`<p class="game-muted">Last game in the saved schedule: ${dateLabel(lastDate)}.</p>`:''}<div class="game-actions"><a class="refresh-games" href="https://www.tdsb.on.ca/sports/sportsresults/Mode/Schedule/ShowAll/1/EducationUnitId/5550" target="_blank" rel="noopener noreferrer">View official TDSB schedule</a></div></article>`;
 }
 const older=!next&&game.date<gameFeed.from;
 return `<article class="game-feature ${game.isHome?'feature-home':''}"><div class="feature-top"><span class="feature-label">${next?'UP NEXT':game?.hasScore?'MOST RECENT SCORED GAME':'MOST RECENT GAME'}</span>${venueBadge(game)}</div><p class="feature-sport">${escapeText(game.level)} ${escapeText(game.sport)}</p><h3>Parkdale <span>vs.</span> ${escapeText(game.opponent)}</h3><div class="feature-result">${game.hasScore?`<strong>${game.parkdaleScore} <span>–</span> ${game.opponentScore}</strong><span>Reported score</span>`:`<span>${next?'Scheduled':'No score posted'}</span>`}</div><p class="game-when">${dateLabel(game.date)} · ${escapeText(game.time||'Time TBC')}</p><p class="game-muted">${escapeText(game.location)}</p>${older?'<span class="older-game">Older saved game</span>':''}${gameActions(game)}</article>`;
}
function renderGameHub(){
 const games=gameFeed.games||[];
 const overview=gameFeed.overview||{};
 const recent=overview.latestResult||overview.latestGame;
 const preferred=overview.nextGame||recent;
 const signature=(overview.nextGame?.id||'')+':'+(gameFeed.importedAt||gameFeed.fetchedAt||'')+':'+games.length;
 if(!calendarMonth||(!calendarUserChosen&&calendarSignature!==signature)){calendarDay=preferred?.date||gameFeed.today;calendarMonth=calendarDay.slice(0,7);}
 calendarSignature=signature;
 const futureGames=gameFeed.futureGames||gameFeed.upcoming||[];
 return `<div class="game-features">${featureCard(recent)}${featureCard(overview.nextGame,true)}</div><section class="game-calendar" aria-labelledby="game-calendar-title"><div class="calendar-title-row"><div><h3 id="game-calendar-title">Game calendar</h3><p>All ${games.length} saved games · Toronto time</p></div><div class="calendar-jumps"><button class="refresh-games" type="button" data-show-game="${gameFeed.today}">Today</button>${preferred?`<button class="refresh-games" type="button" data-show-game="${preferred.date}">${overview.nextGame?'Next game':'Latest game'}</button>`:''}</div></div>${futureGames.length?`<div class="upcoming-dates"><h4>Upcoming games</h4><div>${futureGames.map(game=>`<button type="button" data-show-game="${game.date}"><span>${dateLabel(game.date)} · ${escapeText(game.time||'Time TBC')}</span><strong>${escapeText(game.sport)} vs. ${escapeText(game.opponent)}</strong></button>`).join('')}</div></div>`:''}<div class="calendar-layout"><div class="calendar-month"><div class="month-controls"><button type="button" aria-label="Previous month" data-month-step="-1">‹</button><h4>${new Intl.DateTimeFormat('en-CA',{month:'long',year:'numeric',timeZone:'UTC'}).format(new Date(calendarMonth+'-01T12:00:00Z'))}</h4><button type="button" aria-label="Next month" data-month-step="1">›</button></div>${renderCalendarGrid(games)}<div class="calendar-legend"><span><i class="home-dot"></i>Home at Parkdale</span><span><i></i>Other venue</span></div></div><div class="calendar-agenda" aria-live="polite"><h4>${dateLabel(calendarDay)}</h4>${renderDayGames(games.filter(game=>game.date===calendarDay))}</div></div></section>`;
}
function renderCalendarGrid(games){
 const [year,month]=calendarMonth.split('-').map(Number);
 const first=new Date(Date.UTC(year,month-1,1));
 const offset=(first.getUTCDay()+6)%7,days=new Date(Date.UTC(year,month,0)).getUTCDate();
 let html='<div class="calendar-weekdays" aria-hidden="true">'+['Mon','Tue','Wed','Thu','Fri','Sat','Sun'].map(day=>`<span>${day}</span>`).join('')+'</div><div class="calendar-days" role="group" aria-label="Choose a game date">';
 for(let i=0;i<offset;i++)html+='<span class="calendar-pad" aria-hidden="true"></span>';
 for(let day=1;day<=days;day++){
  const date=`${calendarMonth}-${String(day).padStart(2,'0')}`,matches=games.filter(game=>game.date===date);
  html+=`<button type="button" class="calendar-day ${date===calendarDay?'selected-day':''} ${matches.length?'has-games':''}" data-calendar-day="${date}" aria-label="${dateLabel(date)}, ${matches.length} ${matches.length===1?'game':'games'}" aria-pressed="${date===calendarDay}" ${date===gameFeed.today?'aria-current="date"':''}><span>${day}</span><span class="day-dots" aria-hidden="true">${matches.slice(0,3).map(game=>`<i class="${game.isHome?'home-dot':''}"></i>`).join('')}</span></button>`;
 }
 return html+'</div>';
}
function renderDayGames(games){
 if(!games.length)return '<p class="game-muted calendar-empty">No games listed for this day in the saved schedule.</p>';
 return games.map(game=>`<article class="agenda-game ${game.isHome?'agenda-home':''}">${venueBadge(game)}<h5>${escapeText(game.level)} ${escapeText(game.sport)}</h5><p>Parkdale vs. ${escapeText(game.opponent)}</p><div class="agenda-result">${game.hasScore?`<strong>${game.parkdaleScore} – ${game.opponentScore}</strong><span>Reported score</span>`:`<span>${game.date<gameFeed.today?'No score posted':'Score not posted'}</span>`}</div><p class="game-muted">${escapeText(game.time||'Time TBC')} · ${escapeText(game.location)}</p>${game.note?`<p class="game-muted">${escapeText(game.note)}</p>`:''}${game.mapQuery?`<button class="map-button" type="button" data-map-game="${game.id}">${game.isHome?'Parkdale home venue':'View venue map'}</button>`:''}</article>`).join('');
}
function bindGameHub(){
 content.querySelectorAll('[data-calendar-day]').forEach(button=>button.addEventListener('click',()=>{calendarUserChosen=true;calendarDay=button.dataset.calendarDay;render();content.querySelector(`[data-calendar-day="${calendarDay}"]`)?.focus({preventScroll:true});}));
 content.querySelectorAll('[data-month-step]').forEach(button=>button.addEventListener('click',()=>{
  calendarUserChosen=true;const value=new Date(calendarMonth+'-01T12:00:00Z');value.setUTCMonth(value.getUTCMonth()+Number(button.dataset.monthStep));calendarMonth=value.toISOString().slice(0,7);calendarDay=gameFeed.games.find(game=>game.date.startsWith(calendarMonth))?.date||calendarMonth+'-01';const step=button.dataset.monthStep;render();content.querySelector(`[data-month-step="${step}"]`)?.focus({preventScroll:true});
 }));
 content.querySelectorAll('[data-show-game]').forEach(button=>button.addEventListener('click',()=>{calendarUserChosen=true;calendarDay=button.dataset.showGame;calendarMonth=calendarDay.slice(0,7);render();document.querySelector('.game-calendar')?.scrollIntoView({behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth',block:'start'});content.querySelector(`[data-calendar-day="${calendarDay}"]`)?.focus({preventScroll:true});}));
 content.querySelectorAll('[data-map-game]').forEach(button=>button.addEventListener('click',()=>openGameMap(button.dataset.mapGame)));
}
function openGameMap(id){
 const game=gameFeed.games.find(game=>game.id===id);if(!game?.mapQuery)return;
 const dialog=document.querySelector('#game-map'),query=encodeURIComponent(game.mapQuery);
 document.querySelector('#map-title').textContent=game.isHome?'Home at Parkdale':game.location;
 document.querySelector('#map-address').textContent=game.isHome?'Parkdale Collegiate Institute · 209 Jameson Avenue, Toronto':game.mapQuery;
 document.querySelector('#map-game-detail').textContent=`${game.level} ${game.sport} · ${dateLabel(game.date)} · ${game.time||'Time TBC'}`;
 const link=document.querySelector('#open-game-maps');link.href='https://www.google.com/maps/search/?api=1&query='+query;
 const frame=document.createElement('iframe');frame.title=game.location+' venue map';frame.src='https://maps.google.com/maps?q='+query+'&output=embed';frame.referrerPolicy='no-referrer';frame.loading='lazy';
 document.querySelector('#map-frame').replaceChildren(frame);dialog.classList.toggle('home-map',game.isHome);dialog.showModal();
}
document.querySelector('#close-game-map').addEventListener('click',()=>document.querySelector('#game-map').close());
document.querySelector('#game-map').addEventListener('close',()=>document.querySelector('#map-frame').replaceChildren());
