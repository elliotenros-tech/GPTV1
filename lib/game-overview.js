const {createHash}=require('node:crypto');
const {torontoClock}=require('./tdsb');
function gameOverview(source,now=new Date()){
 const today=torontoClock(now);
 const games=source.map(game=>{
  const location=(game.location||'').trim();
  const home=game.locationSchoolId==='5550'||/^parkdale(?:\s+(?:ci|collegiate institute))?$/i.test(location.replace(/\./g,''));
  const known=Boolean(location)&&!/^location not posted$/i.test(location);
  const mapQuery=home?'Parkdale Collegiate Institute, 209 Jameson Avenue, Toronto, Ontario':known?`${location}, Toronto, Ontario, Canada`:null;
  const id=createHash('sha256').update(JSON.stringify([game.date,game.time,game.sport,game.level,game.tier,game.opponent,game.location])).digest('hex').slice(0,16);
  return {...game,id,isHome:home,venueType:home?'home':known?'off-campus':'unknown',mapQuery};
 }).sort((a,b)=>a.date.localeCompare(b.date)||(a.timeMinutes??0)-(b.timeMinutes??0)||a.sport.localeCompare(b.sport));
 const past=game=>game.date<today.date||(game.date===today.date&&(game.hasScore||(game.timeMinutes!==null&&game.timeMinutes<today.minutes)));
 const latestGame=games.filter(past).at(-1)||null;
 const latestResult=games.filter(game=>game.hasScore&&game.date<=today.date).at(-1)||null;
 const futureGames=games.filter(game=>!game.hasScore&&!past(game)&&game.date>=today.date);
 const nextGame=futureGames[0]||null;
 return {games,latestGame,latestResult,nextGame,futureGames};
}
module.exports={gameOverview};
