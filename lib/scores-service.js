const fs = require('node:fs');
const path = require('node:path');
const { SOURCE_URL, parseSchedule, selectWindow } = require('./tdsb');
const { readTdsbHtml, connectionFailure } = require('./tdsb-fetch');
const {gameOverview}=require('./game-overview');
const snapshot = JSON.parse(fs.readFileSync(path.join(__dirname, '../data/tdsb-snapshot.json'), 'utf8'));

function createScoresService({ mode = process.env.TDSB_MODE || 'auto', loadLive, now = () => new Date(), storage } = {}) {
  let current = { games:snapshot.games, source:'snapshot', importedAt:snapshot.importedAt, fetchedAt:null };
  let nextAttempt = 0, pending, warning = null, lastAttempt = null, lastError = null;
  let initialized,storageWarning=null;
  let generation=0,activeImports=0,writes=Promise.resolve();
  function save(document){const write=writes.then(()=>storage.write(document));writes=write.catch(()=>{});return write;}
  function initialize(){return initialized??=(async()=>{if(storage)try{const saved=await storage.read();if(saved)current=saved;}catch{storageWarning='Saved results could not be loaded. The bundled backup may be outdated.';}})();}
  async function persist(document){if(storage)try{await save(document);storageWarning=null;}catch{storageWarning='These results could not be saved permanently. Please try again before restarting the app.';}}
  const readLive = loadLive || readTdsbHtml;
  async function refresh() {
    const requestGeneration=generation;
    lastAttempt = now().getTime();
    try {
      const html=await readLive();
      let games;
      try{games=parseSchedule(html);}catch{
        throw Object.assign(Error('Schedule format changed'),{diagnostic:{code:'PARSE_ERROR',message:'TDSB responded, but its game listings could not be read. The page format may have changed.'}});
      }
      if(requestGeneration!==generation)return;
      current = { games, source:'live', fetchedAt:now().toISOString(), importedAt:null };
      await persist(current);
      if(requestGeneration!==generation)return;
      warning = null;lastError=null;
      nextAttempt = now().getTime() + 15 * 60 * 1000;
    } catch(error) {
      if(requestGeneration!==generation)return;
      lastError=error.diagnostic || connectionFailure(error);
      warning = 'TDSB could not be refreshed. Showing saved information; results and fixtures may have changed.';
      nextAttempt = now().getTime() + 5 * 60 * 1000;
    }
  }
  async function getScores({force=false} = {}) {
    await initialize();
    const requestedAt=now().getTime();
    const manualAllowed=lastAttempt===null||requestedAt-lastAttempt>=60000;
    const deferred=Boolean(force&&!manualAllowed&&!pending);
    if (!activeImports && mode !== 'snapshot' && (pending||requestedAt>=nextAttempt||(force&&manualAllowed))) {
      if (!pending) pending = refresh().finally(()=>{pending=null;});
      await pending;
    }
    return result(deferred);
  }
  function result(deferred=false){
    const overview=gameOverview(current.games,now());
    const dates=current.games.map(game=>game.date).sort();
    return { ...selectWindow(overview.games, now()), games:overview.games,futureGames:overview.futureGames,overview:{latestGame:overview.latestGame,latestResult:overview.latestResult,nextGame:overview.nextGame},source:current.source, sourceUrl:SOURCE_URL,
      coverage:{total:current.games.length,firstDate:dates[0]||null,lastDate:dates.at(-1)||null},
      fetchedAt:current.fetchedAt, importedAt:current.importedAt, warning, storageWarning, timezone:'America/Toronto',
      refresh:{mode,lastAttemptAt:lastAttempt===null?null:new Date(lastAttempt).toISOString(),
        nextAutomaticCheckAt:mode==='snapshot'?null:new Date(nextAttempt).toISOString(),
        manualAvailableAt:lastAttempt===null?null:new Date(lastAttempt+60000).toISOString(),deferred,
        error:mode==='snapshot'?{code:'SNAPSHOT_MODE',message:'Live updates are disabled because TDSB_MODE is set to snapshot.'}:lastError} };
  }
  getScores.importHtml=async html=>{
    await initialize();
    if(typeof html!=='string'||Buffer.byteLength(html)>1500000)throw Object.assign(Error('Choose an HTML page smaller than 1.5 MB.'),{status:400});
    let games;try{games=parseSchedule(html);}catch{throw Object.assign(Error('No recognizable Parkdale schedule was found. Save the Parkdale-filtered TDSB schedule as HTML and try again.'),{status:400});}
    const importGeneration=++generation;
    const document={games,source:'import',fetchedAt:null,importedAt:now().toISOString()};
    // A failed import must not replace the last known good results.
    activeImports++;
    try{
      if(storage)try{await save(document);}catch{throw Object.assign(Error('The page was read, but the results could not be saved. Your previous results were kept.'),{status:503});}
      if(importGeneration===generation){current=document;warning=null;storageWarning=null;lastError=null;nextAttempt=now().getTime()+15*60000;}
      return {imported:games.length,...result()};
    }finally{activeImports--;}
  };
  return getScores;
}
module.exports = { createScoresService };
