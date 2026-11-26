const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {gameOverview}=require('../lib/game-overview');
const {parseSchedule}=require('../lib/tdsb');
const games=parseSchedule(fs.readFileSync(path.join(__dirname,'fixtures/tdsb-schedule.html'),'utf8'));
test('older saved games remain available without inventing a next game',()=>{
 const overview=gameOverview(games,new Date('2026-11-26T12:00:00-05:00'));
 assert.equal(overview.games.length,27);assert.equal(overview.latestGame.date,'2026-11-02');assert.equal(overview.latestGame.hasScore,false);
 assert.equal(overview.latestResult.date,'2026-10-26');assert.equal(overview.nextGame,null);
});
test('next game is future relative to Toronto time; past unreported games stay past',()=>{
 const overview=gameOverview(games,new Date('2026-10-27T12:00:00-04:00'));
 assert.equal(overview.nextGame.date,'2026-10-27');assert.equal(overview.nextGame.time,'3:45 PM');
 const later=gameOverview(games,new Date('2026-10-27T20:00:00-04:00'));
 assert.equal(later.nextGame.date,'2026-10-28');assert.equal(later.latestGame.date,'2026-10-27');
});
test('home status uses venue, not whether Parkdale is the first team',()=>{
 const overview=gameOverview(games,new Date('2026-11-26T12:00:00-05:00'));
 const home=overview.games.find(game=>game.date==='2026-10-26'&&game.sport==='Girls Basketball');
 assert.equal(home.isHome,true);assert.match(home.mapQuery,/209 Jameson/);
 const other=overview.games.find(game=>game.date==='2026-10-26'&&game.sport==='Boys Soccer');
 assert.equal(other.isHome,false);assert.equal(other.venueType,'off-campus');assert.match(other.mapQuery,/North Toronto/);
 const oldRecord=gameOverview([{...games[0],location:'Parkdale CI',locationSchoolId:undefined}],new Date()).games[0];
 assert.equal(oldRecord.isHome,true);
});
test('missing venues get no map; game identities survive reordering',()=>{
 const unknown={...games[0],location:'Location not posted',locationSchoolId:null};
 assert.equal(gameOverview([unknown]).games[0].mapQuery,null);
 const forward=gameOverview(games).games.map(game=>game.id).sort(),reverse=gameOverview([...games].reverse()).games.map(game=>game.id).sort();
 assert.deepEqual(forward,reverse);
});
test('the calendar upcoming list includes future games beyond the two-week summary',()=>{
 const future={...games[0],date:'2026-12-20',hasScore:false,parkdaleScore:null,opponentScore:null};
 const overview=gameOverview([...games,future],new Date('2026-11-26T12:00:00-05:00'));
 assert.equal(overview.nextGame.date,'2026-12-20');assert.equal(overview.futureGames.length,1);
 assert(overview.games.some(game=>game.date==='2026-12-20'));
});
