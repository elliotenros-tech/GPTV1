(()=>{
 const $=s=>document.querySelector(s),form=$('#login-form');let register=false,busy=false;
 function mode(value){if(busy)return;register=value;$('#registration-fields').hidden=!value;$('#accessCode').disabled=!value;$('#accessCode').required=value;$('#password').autocomplete=value?'new-password':'current-password';$('#login-title').textContent=value?'Join Parkdale Athletics.':'Welcome back.';$('#login-description').textContent=value?'Use your school access code to create an account.':'Log in to view school events, tryouts and games.';$('#submit-login').textContent=value?'Create account':'Log in';$('#show-login').setAttribute('aria-pressed',String(!value));$('#show-register').setAttribute('aria-pressed',String(value));$('#login-status').textContent='';}
 $('#show-login').onclick=()=>mode(false);$('#show-register').onclick=()=>mode(true);
 form.addEventListener('submit',async e=>{e.preventDefault();if(busy)return;busy=true;$('#submit-login').disabled=true;$('#login-status').textContent='';
  try{const response=await fetch('/api/auth/'+(register?'register':'login'),{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(Object.fromEntries(new FormData(form)))});const result=await response.json();if(!response.ok)throw Error(result.error||'Could not sign in.');location.replace('/');}
  catch(error){$('#login-status').textContent=error.message||'Could not connect. Please retry.';}
  finally{busy=false;$('#submit-login').disabled=false;}
 });
 fetch('/api/auth/me',{cache:'no-store'}).then(r=>r.json()).then(data=>{if(data.username)location.replace('/');}).catch(()=>{});
})();
