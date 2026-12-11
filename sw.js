const CACHE='silkloop-2027-v29';
const SHELL=['./app-android.js?v=29','./journal-print.js?v=29','./journal-print.html','./journal-copy.js?v=29','./journal-collection.js?v=29','./journal.js?v=29','./journal.css?v=29','./itinerary26-central.js?v=29','./itinerary26-caucasus-balkans.js?v=29','./itinerary26-turkiye-egypt.js?v=29','./itinerary26-uae.js?v=29','./itinerary26.js?v=29','./itinerary27-egypt.js?v=29','./itinerary27-uae.js?v=29','./itinerary27-reference.md','./itinerary26-reference.md','./ledger-rates.js?v=29','./geo-data.js?v=29','./geo.js?v=29','./geo-reference.md','./ledger-public-data.js?v=29','./ledger-store.js?v=29','./ledger-reference.md','./ledger-core.js?v=29','./ledger.js?v=29','./ledger.css?v=29','./revision58.js?v=29','./revision58-reference.md','./','./fare-targets.js?v=29','./fare-reference.md','./booking-data.js?v=29','./booking-calendar.js?v=29','./booking-calendar.css?v=29','./booking-reference.md','./dining.css?v=29','./dining-data.js?v=29','./dining.js?v=29','./dining-reference.md','./index.html','./app.css?v=29','./postcards.css?v=29','./postcards.js?v=29','./postcards-reference.md','./stays.js?v=29','./stays.css?v=29','./trip-tools.js?v=29','./app.js?v=29','./data.js?v=29','./private-vault.js?v=29','./preparation.js?v=29','./flight-watch.js?v=29','./planning.js?v=29','./food.js?v=29','./fruit.js?v=29','./toilets.js?v=29','./manifest.webmanifest','./icon-192.png','./icon-512.png','./vendor/leaflet.js','./vendor/leaflet.css'];
self.addEventListener('install',event=>event.waitUntil(caches.open(CACHE).then(cache=>cache.addAll(SHELL)).then(()=>self.skipWaiting())));
self.addEventListener('activate',event=>event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('silkloop-2027-')&&k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',event=>{
  const url=new URL(event.request.url);
  if(event.request.method!=='GET'||url.origin!==self.location.origin)return;
  // Online map tiles belong to their provider and are never prefetched here.
  if(event.request.mode==='navigate'){
    event.respondWith(fetch(event.request).catch(()=>caches.match('./index.html').then(r=>r||caches.match('./'))));
    return;
  }
  event.respondWith(caches.match(event.request).then(cached=>cached||fetch(event.request)));
});


