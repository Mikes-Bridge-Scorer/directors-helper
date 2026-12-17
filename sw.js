/* Declarer Challenge: works offline once opened. Change VERSION to push an update.
   SHIP WIFI: on a ship's wifi without an internet package the phone thinks it is online, but requests
   hang or are answered by the ship's login page. So the network only gets WAIT_MS to give a proper
   reply; otherwise the saved copy is used straight away (a late reply still updates the saved copy for
   next time). A login page or redirect is never saved: pages must carry the app's mark,
   data must be real JSON, pictures must be pictures. Pictures and icons are cache-first. */
const VERSION='declarer-challenge-v7';
const WAIT_MS=3500;
const FILES=["./", "./index.html", "./hands.json", "./manifest.webmanifest", "./icon-192.png", "./icon-512.png", "./icon-maskable-512.png"];
self.addEventListener('install',e=>{
  e.waitUntil(caches.open(VERSION).then(c=>Promise.all(FILES.map(u=>
    fetch(new Request(u,{cache:'reload'})).then(r=>genuine(r,new URL(u,location).pathname).then(ok=>{if(!ok)throw new Error(u);return c.put(u,r);}))
  ))).then(()=>self.skipWaiting()));
});
self.addEventListener('activate',e=>{
  e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x!==VERSION).map(x=>caches.delete(x)))).then(()=>self.clients.claim()));
});
const good=r=>r&&r.ok&&!r.redirected&&r.type!=='opaqueredirect';
// a ship's login page can arrive looking like a normal page, so check it really is ours before saving
const MARK='Declarer';
function genuine(r,path){
  if(!good(r))return Promise.resolve(false);
  const ct=(r.headers.get('content-type')||'').toLowerCase();
  if(/\.(json|webmanifest)$/.test(path))return r.clone().text().then(x=>{try{JSON.parse(x);return true;}catch(e){return false;}});
  if(/\.css$/.test(path))return Promise.resolve(ct.includes('css'));
  if(/\.(png|jpg|jpeg|webp|svg|ico)$/.test(path))return Promise.resolve(ct.startsWith('image/'));
  if(/\.js$/.test(path))return Promise.resolve(ct.includes('javascript'));
  return r.clone().text().then(x=>x.includes(MARK));   // the app's own page carries this mark
}
const save=(key,r)=>{const c=r.clone();caches.open(VERSION).then(ca=>ca.put(key,c));};
const saved=key=>caches.match(key).then(hit=>hit||caches.match('./index.html'));
self.addEventListener('fetch',e=>{
  const req=e.request;
  if(req.method!=='GET')return;
  const u=new URL(req.url);
  if(u.origin!==location.origin)return;               // other websites (results, join) are left alone
  const key=new Request(u.origin+u.pathname);         // ignore ?query so links open offline
  const isShell=req.mode==='navigate'||/\/$/.test(u.pathname)||/\.(html|json)$/.test(u.pathname);
  if(isShell){                                        // the app itself and its data: fresh if quick, else saved
    const net=fetch(key.url,{cache:'no-cache'}).then(r=>genuine(r,u.pathname).then(ok=>{if(ok){save(key,r);return r;}throw new Error('not ours');}));
    e.waitUntil(net.catch(()=>{}));
    e.respondWith(new Promise(resolve=>{
      let done=false;
      const useSaved=()=>{if(done)return;saved(key).then(hit=>{if(hit){done=true;resolve(hit);}else net.then(r=>{done=true;resolve(r);},()=>{done=true;resolve(Response.error());});});};
      const t=setTimeout(useSaved,WAIT_MS);
      net.then(r=>{if(!done){done=true;clearTimeout(t);resolve(r);}},()=>{clearTimeout(t);useSaved();});
    }));
    return;
  }
  e.respondWith(caches.match(key).then(hit=>{        // pictures, styles, icons: saved copy first
    const net=fetch(key.url,{cache:'no-cache'}).then(r=>genuine(r,u.pathname).then(ok=>{if(ok){save(key,r);return r;}return null;})).catch(()=>null);
    if(hit){e.waitUntil(net);return hit;}
    return net.then(r=>r||caches.match('./index.html'));
  }));
});
