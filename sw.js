const CACHE='silkloop-2027-v30';
const SHELL=['./app-android.js?v=30','./journal-print.js?v=30','./journal-print.html','./journal-copy.js?v=30','./journal-collection.js?v=30','./journal.js?v=30','./journal.css?v=30','./itinerary26-central.js?v=30','./itinerary26-caucasus-balkans.js?v=30','./itinerary26-turkiye-egypt.js?v=30','./itinerary26-uae.js?v=30','./itinerary26.js?v=30','./itinerary27-egypt.js?v=30','./itinerary27-uae.js?v=30','./itinerary27-reference.md','./itinerary26-reference.md','./ledger-rates.js?v=30','./geo-data.js?v=30','./geo.js?v=30','./geo-reference.md','./ledger-public-data.js?v=30','./ledger-store.js?v=30','./ledger-reference.md','./ledger-core.js?v=30','./ledger.js?v=30','./ledger.css?v=30','./revision58.js?v=30','./revision58-reference.md','./','./fare-targets.js?v=30','./fare-reference.md','./booking-data.js?v=30','./booking-calendar.js?v=30','./booking-calendar.css?v=30','./booking-reference.md','./dining.css?v=30','./dining-data.js?v=30','./dining.js?v=30','./dining-reference.md','./index.html','./app.css?v=30','./postcards.css?v=30','./postcards.js?v=30','./postcards-reference.md','./stays.js?v=30','./stays.css?v=30','./trip-tools.js?v=30','./app.js?v=30','./data.js?v=30','./private-vault.js?v=30','./preparation.js?v=30','./flight-watch.js?v=30','./planning.js?v=30','./food.js?v=30','./fruit.js?v=30','./toilets.js?v=30','./manifest.webmanifest','./icon-192.png','./icon-512.png','./vendor/leaflet.js','./vendor/leaflet.css'];
self.addEventListener('install',event=>event.waitUntil(caches.open(CACHE).then(cache=>cache.addAll(SHELL)).then(()=>self.skipWaiting())));
self.addEventListener('activate',event=>event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('silkloop-2027-')&&k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',event=>{
  const url=new URL(event.request.url);
  if(event.request.method!=='GET'||url.origin!==self.location.origin)return;
  // Online map tiles belong to their provider and are never prefetched here.
  if(event.request.mode==='navigate'){
    if(url.pathname.endsWith('/journal-print.html')){
      event.respondWith(fetch(event.request).catch(()=>caches.match('./journal-print.html')));
      return;
    }
    event.respondWith(fetch(event.request).catch(()=>caches.match('./index.html').then(r=>r||caches.match('./'))));
    return;
  }
  event.respondWith(caches.match(event.request).then(cached=>cached||fetch(event.request)));
});


