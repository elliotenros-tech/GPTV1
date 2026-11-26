(()=>{
 const standalone=matchMedia('(display-mode: standalone)').matches||navigator.standalone===true;
 const phone=matchMedia('(max-width: 900px)').matches&&(matchMedia('(pointer: coarse)').matches||navigator.maxTouchPoints>0);
 if(!standalone||!phone||matchMedia('(prefers-reduced-motion: reduce)').matches)return;
 const splash=document.createElement('div');
 splash.className='app-launch';
 splash.setAttribute('aria-hidden','true');
 splash.innerHTML='<img class="launch-panther" src="/icons/leaping-panther.png" alt="" fetchpriority="high"><div class="launch-impact"></div><div class="launch-mark"><img src="/icons/icon-512.png" alt="" width="112" height="112"><div class="launch-name">PARKDALE<span>ATHLETICS</span></div><div class="launch-line"></div></div>';
 document.body.append(splash);
 // This never waits for network data or blocks interaction with the app.
 const dismiss=()=>splash.remove();
 setTimeout(()=>splash.classList.add('is-leaving'),1850);
 setTimeout(dismiss,2200);
 window.addEventListener('pagehide',dismiss,{once:true});
})();
