const CACHE='silkloop-2027-v28';
const SHELL=['./journal-copy.js?v=28','./journal-collection.js?v=28','./journal.js?v=28','./journal.css?v=28','./itinerary26-central.js?v=28','./itinerary26-caucasus-balkans.js?v=28','./itinerary26-turkiye-egypt.js?v=28','./itinerary26-uae.js?v=28','./itinerary26.js?v=28','./itinerary27-egypt.js?v=28','./itinerary27-uae.js?v=28','./itinerary27-reference.md','./itinerary26-reference.md','./ledger-rates.js?v=28','./geo-data.js?v=28','./geo.js?v=28','./geo-reference.md','./ledger-public-data.js?v=28','./ledger-store.js?v=28','./ledger-reference.md','./ledger-core.js?v=28','./ledger.js?v=28','./ledger.css?v=28','./revision58.js?v=28','./revision58-reference.md','./','./fare-targets.js?v=28','./fare-reference.md','./booking-data.js?v=28','./booking-calendar.js?v=28','./booking-calendar.css?v=28','./booking-reference.md','./dining.css?v=28','./dining-data.js?v=28','./dining.js?v=28','./dining-reference.md','./index.html','./app.css?v=28','./postcards.css?v=28','./postcards.js?v=28','./postcards-reference.md','./stays.js?v=28','./stays.css?v=28','./trip-tools.js?v=28','./app.js?v=28','./data.js?v=28','./private-vault.js?v=28','./preparation.js?v=28','./flight-watch.js?v=28','./planning.js?v=28','./food.js?v=28','./fruit.js?v=28','./toilets.js?v=28','./manifest.webmanifest','./icon-192.png','./icon-512.png','./vendor/leaflet.js','./vendor/leaflet.css'];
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


