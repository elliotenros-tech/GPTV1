const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const os = require('node:os');
const eventIcons = require('../public/event-icons');
const seed = require('../data/schedules-seed.json');
const fail = (message,status=400) => Object.assign(new Error(message),{status});

function validateEvent(input, category) {
  if (!input || typeof input !== 'object') throw fail('Enter event details.');
  function text(key,required=false,max=120) {
    const value = input[key] ?? '';
    if(typeof value !== 'string' || value.trim().length>max || (required&&!value.trim())) throw fail(`Check the ${key} field.`);
    return value.trim();
  }
  const informationOnly=category==='intramurals'&&(input.informationOnly===true||input.informationOnly==='true');
  const event = {sport:text('sport',true,60),date:informationOnly?'':text('date',true,10),start:informationOnly?'':text('start',false,5),end:informationOnly?'':text('end',false,5),place:text('place',!informationOnly),detail:text('detail',false,120)};
  const validDate=value=>/^\d{4}-\d{2}-\d{2}$/.test(value)&&Number.isFinite(Date.parse(value+'T12:00:00Z'))&&new Date(value+'T12:00:00Z').toISOString().slice(0,10)===value;
  if(!informationOnly&&!validDate(event.date))throw fail('Enter a valid date.');
  event.informationOnly=informationOnly;
  event.endDate=informationOnly?'':text('endDate',false,10);
  if(event.endDate&&(!validDate(event.endDate)||event.endDate<event.date))throw fail('End date must be on or after the start date.');
  const validTime=value=>/^([01]\d|2[0-3]):[0-5]\d$/.test(value);
  if((event.start&&!validTime(event.start))||(event.end&&!validTime(event.end)))throw fail('Enter a valid time.');
  if(event.end&&!event.start)throw fail('Enter a start time or leave both times blank.');
  if(event.end&&event.end<=event.start)throw fail('End time must be after start time on the same day.');
  event.icon=text('icon',false,30);
  if(event.icon&&!Object.hasOwn(eventIcons,event.icon))throw fail('Choose an icon from the list.');
  if(category==='tryouts'){
    event.level=text('level',true,80);event.teacher=text('teacher',false,80);
    event.classroomCode=text('classroomCode',false,40);
  }
  event.information=text('information',informationOnly,2000);
  return event;
}

const defaultFile = process.platform==='darwin'
  ? path.join(os.homedir(),'Library/Application Support/ParkdaleAthletics/schedules.json')
  : path.join(__dirname,'../data/schedules.local.json');
function createScheduleStore(file = process.env.SCHEDULES_FILE || defaultFile) {
  function read() {
    if(!fs.existsSync(file))return structuredClone(seed);
    const data=JSON.parse(fs.readFileSync(file,'utf8'));
    if(!Number.isInteger(data.revision)||!Array.isArray(data.intramurals)||!Array.isArray(data.tryouts))throw Error('Saved schedules could not be read.');
    return data;
  }
  function change(request) {
    const current=applyScheduleChange(read(),request);
    fs.mkdirSync(path.dirname(file),{recursive:true});
    const temporary=file+'.'+crypto.randomUUID()+'.tmp';
    try {
      fs.writeFileSync(temporary,JSON.stringify(current,null,2)+'\n',{mode:0o600});
      fs.renameSync(temporary,file);
    }finally{if(fs.existsSync(temporary))fs.unlinkSync(temporary);}
    return current;
  }
  return {read,change};
}
function applyScheduleChange(data,request){
    const current=structuredClone(data);
    if(request.revision!==current.revision)throw fail('Schedules changed in another window. Reload the list before saving.',409);
    if(request.action==='import'){
      if(!request.backup||typeof request.backup!=='object')throw fail('Choose a valid schedule backup.');
      for(const category of ['intramurals','tryouts']){
        const entries=request.backup[category];
        if(!Array.isArray(entries)||entries.length>250)throw fail('Invalid backup. Maximum 250 events per section.');
        current[category]=entries.map(entry=>({...validateEvent(entry,category),id:crypto.randomUUID(),sample:entry.sample===true}));
      }
    }else{
    if(!['intramurals','tryouts'].includes(request.category))throw fail('Choose intramurals or tryouts.');
    const entries=current[request.category];
    if(request.action==='delete'){
      const index=entries.findIndex(x=>x.id===request.id);
      if(index<0)throw fail('This event no longer exists.',404);
      entries.splice(index,1);
    }else if(request.action==='upsert'){
      const event=validateEvent(request.event,request.category);
      if(request.event.id){
        const index=entries.findIndex(x=>x.id===request.event.id);
        if(index<0)throw fail('This event no longer exists.',404);
        entries[index]={...event,id:request.event.id,sample:false};
      }else{
        if(entries.length>=250)throw fail('Maximum 250 events per section. Delete older entries first.');
        entries.push({...event,id:crypto.randomUUID(),sample:false});
      }
    }else throw fail('Unknown action.');
    }
    current.revision++;
    current.updatedAt=new Date().toISOString();
    return current;
}
module.exports={createScheduleStore,validateEvent,applyScheduleChange};
