const CACHE='parkdale-pwa-v3';
const OFFLINE='/offline.html';
const ASSETS=[OFFLINE,'/icons/icon-192.png','/icons/icon-512.png','/icons/apple-touch-icon.png','/icons/leaping-panther.png'];
self.addEventListener('install',event=>{
 event.waitUntil(caches.open(CACHE).then(cache=>cache.addAll(ASSETS)));
});
self.addEventListener('activate',event=>{
 event.waitUntil((async()=>{
  for(const name of await caches.keys())if(name.startsWith('parkdale-pwa-')&&name!==CACHE)await caches.delete(name);
  await self.clients.claim();
 })());
});
self.addEventListener('message',event=>{
 if(event.data?.type==='SKIP_WAITING')self.skipWaiting();
});
self.addEventListener('fetch',event=>{
 const request=event.request,url=new URL(request.url);
 // API responses, edits, credentials and expiring Realtime capabilities are never cached.
 if(request.method!=='GET'||url.origin!==self.location.origin||url.pathname.startsWith('/api/'))return;
 if(request.mode==='navigate'){
  event.respondWith(fetch(request).catch(async()=>
   (await caches.match(OFFLINE))||new Response('Connect to the internet to open Parkdale Athletics.',{status:503,headers:{'Content-Type':'text/plain'}})
  ));
 }else if(ASSETS.includes(url.pathname)){
  event.respondWith(caches.match(request).then(cached=>cached||fetch(request)));
 }
});

self.addEventListener('push',event=>{
 let data;try{data=event.data?.json();}catch{data=null;}
 event.waitUntil(self.registration.showNotification(data?.title||'Parkdale Athletics',{
  body:data?.body||'Open the app for details.',icon:'/icons/icon-192.png',badge:'/icons/icon-192.png',
  tag:data?.tag||'parkdale-event',data:{url:data?.url==='/?view=tryouts'?'/?view=tryouts':'/?view=intramurals'}
 }));
});
self.addEventListener('notificationclick',event=>{
 event.notification.close();
 const url=new URL(event.notification.data?.url||'/',self.location.origin).href;
 event.waitUntil((async()=>{
  for(const client of await self.clients.matchAll({type:'window',includeUncontrolled:true})){
   if(new URL(client.url).origin===self.location.origin){await client.navigate(url);return client.focus();}
  }
  return self.clients.openWindow(url);
 })());
});
