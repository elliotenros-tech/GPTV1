const fs=require('node:fs');
const path=require('node:path');
const os=require('node:os');
const crypto=require('node:crypto');
function validate(document){
 if(!document||!Array.isArray(document.games)||!['live','import'].includes(document.source))throw Error('Saved scores are invalid.');
 return document;
}
function createScoresStore({sql,file=process.env.SCORES_FILE}={}){
 if(sql||process.env.DATABASE_URL){
  sql??=require('./neon-sql').createSql();
  let ready;
  function initialize(){return ready??=(async()=>{await sql`CREATE TABLE IF NOT EXISTS parkdale_scores (id integer PRIMARY KEY CHECK (id = 1), payload jsonb NOT NULL)`;})().catch(error=>{ready=null;throw error;});}
  return {
   async read(){await initialize();const rows=await sql`SELECT payload FROM parkdale_scores WHERE id = 1`;return rows[0]?validate(rows[0].payload):null;},
   async write(document){validate(document);await initialize();await sql`INSERT INTO parkdale_scores (id, payload) VALUES (1, ${JSON.stringify(document)}::jsonb) ON CONFLICT (id) DO UPDATE SET payload = EXCLUDED.payload`;}
  };
 }
 file??=process.platform==='darwin'?path.join(os.homedir(),'Library/Application Support/ParkdaleAthletics/scores.json'):path.join(__dirname,'../data/scores.local.json');
 return {
  async read(){return fs.existsSync(file)?validate(JSON.parse(fs.readFileSync(file,'utf8'))):null;},
  async write(document){validate(document);fs.mkdirSync(path.dirname(file),{recursive:true});const temporary=file+'.'+crypto.randomUUID()+'.tmp';try{fs.writeFileSync(temporary,JSON.stringify(document)+'\n',{mode:0o600});fs.renameSync(temporary,file);}finally{if(fs.existsSync(temporary))fs.unlinkSync(temporary);}}
 };
}
module.exports={createScoresStore};
