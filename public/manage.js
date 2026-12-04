const $=selector=>document.querySelector(selector);
const escapeHtml=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
let editorToken='', saved=null, busy=false;
const form=$('#event-form');
for(const [value,[symbol,label]] of Object.entries(eventIcons))$('#icon').add(new Option(`${symbol} ${label}`,value));
$('#date').addEventListener('change',()=>{$('#endDate').min=$('#date').value;});
const category=()=>$('#category').value;
function status(text,error=false){const notice=$('#editor-status');const changed=notice.textContent!==text;notice.textContent=text;notice.classList.toggle('error',error);if(text&&changed&&!matchMedia('(prefers-reduced-motion: reduce)').matches&&typeof notice.animate==='function')notice.animate([{opacity:.3,transform:'translateY(3px)'},{opacity:1,transform:'translateY(0)'}],{duration:170,easing:'ease-out'});}
async function request(url,options={}){
 const response=await fetch(url,{...options,headers:{'Content-Type':'application/json',Authorization:'Bearer '+editorToken,...options.headers},cache:'no-store'});
 const data=await response.json();
 if(!response.ok){if(response.status===401)lock();throw Error(data.error||'Request failed.');}
 return data;
}
function lock(){editorToken='';saved=null;$('#editor-workspace').hidden=true;$('#unlock-panel').hidden=false;$('#lock-editor').hidden=true;$('#editor-code').value='';}
function updatePostKind(){
 const info=category()==='intramurals'&&$('#post-kind').value==='true';
 $('#event-timing').hidden=info;
 for(const id of ['date','endDate','start','end'])$('#'+id).disabled=info;
 $('#date').required=!info;$('#place').required=!info;$('#information').required=info;
 $('#location-optional').hidden=!info;
 $('#post-kind-label').hidden=category()==='tryouts';
}
$('#post-kind').addEventListener('change',updatePostKind);
function resetForm(){
 form.reset();form.elements.id.value='';$('#endDate').removeAttribute('min');
 const tryout=category()==='tryouts';
 $('#tryout-fields').hidden=!tryout;$('#level').required=tryout;
 $('#level').disabled=!tryout;$('#teacher').disabled=!tryout;
 $('#classroomCode').disabled=!tryout;
 $('#detail-label').hidden=tryout;$('#detail').disabled=tryout;
 $('#form-title').textContent=tryout?'Add tryout':'Add event';
 $('#cancel-edit').textContent='Clear';updatePostKind();
}
function listEvents(){
 const items=[...(saved?.[category()]||[])].sort((a,b)=>String(a.date||'9999').localeCompare(String(b.date||'9999'))||String(a.start??'').localeCompare(String(b.start??'')));
 $('#event-list').innerHTML=items.length?items.map(event=>`<article class="editor-event"><div><strong>${escapeHtml(event.sport)}</strong>${event.sample?'<span class="sample-tag">Sample</span>':''}<p>${event.informationOnly?'Information only':escapeHtml(event.date)}${event.endDate&&event.endDate!==event.date?' to '+escapeHtml(event.endDate):''}${event.start?' · '+escapeHtml(event.start)+(event.end?'–'+escapeHtml(event.end):''):''}</p><p>${escapeHtml(event.place)}${category()==='tryouts'?' · '+escapeHtml(event.level):''}</p></div><div class="event-actions"><button class="refresh-games" data-edit="${escapeHtml(event.id)}" aria-label="Edit ${escapeHtml(event.sport)} on ${escapeHtml(event.date)}">Edit</button><button class="delete-button" data-delete="${escapeHtml(event.id)}" aria-label="Delete ${escapeHtml(event.sport)} on ${escapeHtml(event.date)}">Delete</button></div></article>`).join(''):'<p class="editor-hint">No events. Add one using the form.</p>';
}
async function loadList(){saved=await request('/api/schedules');listEvents();}
function setBusy(value){busy=value;$('#save-event').disabled=value;$('#category').disabled=value;$('#reload-list').disabled=value;$('#new-event').disabled=value;}
$('#scores-import-form').addEventListener('submit',async event=>{
 event.preventDefault();if(busy)return;
 const file=$('#scores-html').files[0];if(!file)return;
 const notice=$('#scores-import-status');notice.textContent='';notice.classList.remove('error');$('#view-imported-scores').hidden=true;
 if(file.size>1500000){notice.textContent='Choose an HTML page smaller than 1.5 MB.';notice.classList.add('error');return;}
 setBusy(true);$('#import-scores').disabled=true;$('#import-scores').textContent='Importing…';
 try{const result=await request('/api/editor/scores-import',{method:'POST',body:JSON.stringify({html:await file.text()})});
  const range=result.coverage?.firstDate?` The file contains dates from ${result.coverage.firstDate} to ${result.coverage.lastDate}.`:'';
  const empty=!result.scores.length&&!result.upcoming.length?' No games match the two-week windows; older games remain available in the calendar.':'';
  const unreported=result.unreportedCount?` ${result.unreportedCount} past games in this period have no posted score.`:'';
  notice.textContent=`Imported ${result.imported} Parkdale games.${range} Showing ${result.scores.length} scores (${result.from} to ${result.today}) and ${result.upcoming.length} upcoming games (through ${result.through}).${empty}${unreported}`;
  if(typeof BroadcastChannel!=='undefined'){const channel=new BroadcastChannel('parkdale-scores');channel.postMessage('updated');channel.close();}
  $('#view-imported-scores').hidden=false;$('#scores-html').value='';
 }catch(error){notice.textContent=error.message;notice.classList.add('error');if($('#editor-workspace').hidden)status(error.message,true);}finally{setBusy(false);$('#import-scores').disabled=false;$('#import-scores').textContent='Import TDSB page';}
});
$('#export-schedules').addEventListener('click',async()=>{
 if(busy)return;setBusy(true);
 try{await loadList();const url=URL.createObjectURL(new Blob([JSON.stringify(saved,null,2)+'\n'],{type:'application/json'}));const link=document.createElement('a');link.href=url;link.download='parkdale-schedules-backup.json';link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);status('Backup downloaded. Keep a copy before moving the website.');}
 catch(error){status(error.message,true);}finally{setBusy(false);}
});
$('#import-schedules').addEventListener('click',()=>{if(!busy)$('#backup-file').click();});
$('#backup-file').addEventListener('change',async event=>{
 const file=event.target.files[0];if(!file)return;
 if(busy){event.target.value='';return;}
 if(file.size>1500000){status('Backup is too large. Maximum size is 1.5 MB.',true);event.target.value='';return;}
 if(!confirm('Replace all events and tryouts with this backup? Download a backup first to keep the current schedule.')){event.target.value='';return;}
 setBusy(true);
 try{const backup=JSON.parse(await file.text());saved=await request('/api/schedules',{method:'POST',body:JSON.stringify({revision:saved.revision,action:'import',backup})});listEvents();resetForm();status('Backup restored. Both sections are now updated.');}
 catch(error){status(error instanceof SyntaxError?'This is not a valid JSON backup.':error.message,true);}finally{event.target.value='';setBusy(false);}
});
$('#unlock-form').addEventListener('submit',async event=>{
 event.preventDefault();editorToken=$('#editor-code').value.trim();
 try{await request('/api/editor/session',{method:'POST'});await loadList();$('#unlock-panel').hidden=true;$('#editor-workspace').hidden=false;$('#lock-editor').hidden=false;$('#editor-code').value='';resetForm();status('');}
 catch(error){status(error.message,true);}
});
$('#lock-editor').addEventListener('click',()=>{lock();status('Editor locked.');});
$('#category').addEventListener('change',()=>{resetForm();listEvents();status('');});
$('#new-event').addEventListener('click',()=>{if(busy)return;resetForm();$('#sport').focus();status('');});
$('#cancel-edit').addEventListener('click',()=>{if(busy)return;resetForm();status('');});
$('#reload-list').addEventListener('click',async()=>{if(busy)return;setBusy(true);try{await loadList();status('List reloaded. Check your details before saving.');}catch(error){status(error.message,true);}finally{setBusy(false);}});
$('#event-list').addEventListener('click',async event=>{
 const edit=event.target.closest('[data-edit]'),remove=event.target.closest('[data-delete]');
 if((!edit&&!remove)||busy)return;
 const id=edit?.dataset.edit||remove.dataset.delete;
 const entry=saved[category()].find(x=>x.id===id);if(!entry)return;
 if(edit){resetForm();for(const [key,value] of Object.entries(entry)){if(key==='informationOnly')$('#post-kind').value=String(value);else if(form.elements[key])form.elements[key].value=value;}updatePostKind();$('#form-title').textContent=category()==='tryouts'?'Edit tryout':'Edit event';$('#cancel-edit').textContent='Cancel';$('#sport').focus();status('');return;}
 if(!confirm(`Delete ${entry.sport} on ${entry.date}?`))return;
 setBusy(true);
 try{saved=await request('/api/schedules',{method:'POST',body:JSON.stringify({revision:saved.revision,category:category(),action:'delete',id})});listEvents();if(form.elements.id.value===id)resetForm();status('Event deleted.');}
 catch(error){status(error.message,true);}finally{setBusy(false);}
});
form.addEventListener('submit',async event=>{
 event.preventDefault();if(busy||!form.reportValidity())return;
 const input=Object.fromEntries(new FormData(form));
 if(input.end&&(!input.start||input.end<=input.start)){status('End time must be after start time.',true);return;}
 setBusy(true);
 try{saved=await request('/api/schedules',{method:'POST',body:JSON.stringify({revision:saved.revision,category:category(),action:'upsert',event:input})});listEvents();resetForm();status('Saved. The athletics page will show your changes.');}
 catch(error){status(error.message,true);}finally{setBusy(false);}
});
resetForm();

$('#draft-tryout').addEventListener('click',async()=>{
 if(busy||category()!=='tryouts'||!form.reportValidity())return;
 if(!confirm('Generate a draft using your Neon AI Gateway credits?'))return;
 setBusy(true);$('#draft-tryout').disabled=true;
 try{const result=await request('/api/editor/tryout-draft',{method:'POST',body:JSON.stringify(Object.fromEntries(new FormData(form)))});$('#information').value=result.text;status('Draft added. Review it, then save the event.');}
 catch(error){status(error.message,true);}
 finally{setBusy(false);$('#draft-tryout').disabled=false;}
});

$('#check-live-scores').addEventListener('click',async()=>{
 if(busy)return;
 const button=$('#check-live-scores'),notice=$('#live-scores-status');
 setBusy(true);button.disabled=true;notice.classList.remove('error');notice.textContent='Checking TDSB from the website server…';
 try{
  const result=await request('/api/editor/scores-refresh',{method:'POST'});
  const refresh=result.refresh||{},error=refresh.error;
  if(refresh.mode==='snapshot'){
   notice.classList.add('error');notice.textContent='SNAPSHOT_MODE: Live fetching is disabled. In Render Environment, change TDSB_MODE to auto (or remove it), then save and deploy. Check again after the app is live.';
  }else if(error){
   notice.classList.add('error');notice.textContent=error.code+': '+error.message+' Saved games have been kept.'+(refresh.deferred?' A fresh check is available one minute after the previous attempt.':'');
  }else if(result.source==='live'){
   notice.textContent='Live TDSB connection works. Read '+result.coverage.total+' Parkdale games. '+(result.fetchedAt?'Fetched '+new Intl.DateTimeFormat('en-CA',{dateStyle:'medium',timeStyle:'short',timeZone:'America/Toronto'}).format(new Date(result.fetchedAt))+' (Toronto time). ':'')+'Automatic checks run when scores are opened, at most every 15 minutes.';
   if(result.storageWarning){notice.classList.add('error');notice.textContent+=' '+result.storageWarning;}
  }else{
   notice.textContent=refresh.deferred?'A check ran recently. Wait one minute and try again.':'Showing saved games. Try the connection check again in a minute.';
  }
 }catch(error){notice.classList.add('error');notice.textContent=error.message;}
 finally{setBusy(false);button.disabled=false;}
});
