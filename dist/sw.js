/* Service Worker für die Holzbaurechner-App.
   build.js setzt Version und Dateiliste ein und legt die Datei als /sw.js ab.
   Seiten: erst Netz (max. 3 s), sonst gespeicherte Fassung. Dateien unter /assets/: aus dem Speicher. */
const VERSION = '6a672f3158';
const PRECACHE = [
  "/",
  "/adventskalender-rechner/",
  "/balkonkraftwerk-aufstaenderung-rechner/",
  "/baugenehmigung/",
  "/betonbeschichtung/",
  "/carport-rechner/",
  "/datenschutz/",
  "/en/",
  "/en/about/",
  "/en/building-with-clay/",
  "/en/carport-calculator/",
  "/en/clay-plaster-calculator/",
  "/en/contact/",
  "/en/deck-joist-calculator/",
  "/en/decking-calculator/",
  "/en/fence-calculator/",
  "/en/garage-floor-coating/",
  "/en/is-clay-plaster-worth-it/",
  "/en/legal-notice/",
  "/en/pallet-bed-calculator/",
  "/en/patio-cover-calculator/",
  "/en/plug-in-solar-guide/",
  "/en/plug-in-solar-planner/",
  "/en/privacy/",
  "/en/raised-bed-calculator/",
  "/en/table-calculator/",
  "/en/wine-crate-calculator/",
  "/gartenplaner/",
  "/gartenzaun-rechner/",
  "/gluehweinhuette-rechner/",
  "/hochbeet-rechner/",
  "/holz-fuer-draussen/",
  "/holz-weihnachtsbaum-rechner/",
  "/holzliste/",
  "/holzpreise/",
  "/holzstern-rechner/",
  "/holzterrasse-rechner/",
  "/impressum/",
  "/klappbank-rechner/",
  "/kontakt/",
  "/krippenstall-rechner/",
  "/lehmbau/",
  "/lehmputz-rechner/",
  "/lohnt-sich-lehmputz/",
  "/palettenbett-rechner/",
  "/schrankbett-rechner/",
  "/statik/",
  "/terrassenueberdachung-rechner/",
  "/tisch-rechner/",
  "/ueber/",
  "/unterkonstruktion-rechner/",
  "/us/",
  "/us/about/",
  "/us/carport-calculator/",
  "/us/deck-calculator/",
  "/us/deck-joist-span-calculator/",
  "/us/deck-stair-calculator/",
  "/us/fence-calculator/",
  "/us/garage-floor-epoxy-calculator/",
  "/us/lumber-prices/",
  "/us/pallet-bed-calculator/",
  "/us/patio-cover-calculator/",
  "/us/pergola-calculator/",
  "/us/raised-bed-calculator/",
  "/us/table-calculator/",
  "/us/wine-crate-calculator/",
  "/wandflaeche-messen/",
  "/wandklapptisch-rechner/",
  "/weihnachtsprojekte/",
  "/weinkiste-rechner/",
  "/werben/",
  "/manifest.webmanifest",
  "/en/manifest.webmanifest",
  "/us/manifest.webmanifest",
  "/assets/ansicht3d.en.js?v=31d15c6b05",
  "/assets/ansicht3d.js?v=495c7acbf2",
  "/assets/ansicht3d.us.js?v=0cbfa3ca97",
  "/assets/app.en.js?v=a42e7175ec",
  "/assets/app.js?v=60338edf56",
  "/assets/baugenehmigung.js?v=0fdd6b17fd",
  "/assets/betonbeschichtung.js?v=31de40ce89",
  "/assets/gartenplaner.js?v=8b3c06b055",
  "/assets/hero.js?v=bc2d544cec",
  "/assets/holzliste.js?v=45df0f7ae5",
  "/assets/moebel.js?v=c091f8b779",
  "/assets/rechner.en.js?v=c9c75d3be9",
  "/assets/rechner.js?v=2f024a4802",
  "/assets/rechner.us.js?v=e841fd6158",
  "/assets/solarcheck.js?v=54f6074990",
  "/assets/statik.js?v=3ec7e45ba7",
  "/assets/style.css?v=f8637aab7b",
  "/assets/umrechner.js?v=e76a54c311",
  "/assets/wandmesser.js?v=5ffb868121",
  "/assets/fonts/barlow-300.woff2",
  "/assets/fonts/barlow-400.woff2",
  "/assets/fonts/barlow-600.woff2",
  "/assets/fonts/barlow-condensed-600.woff2",
  "/assets/fonts/barlow-condensed-700.woff2",
  "/assets/favicon.svg",
  "/assets/app/icon-192.png",
  "/assets/app/icon-512.png",
  "/assets/app/apple-touch-icon.png"
];
const CACHE = 'hbr-' + VERSION;
const NETZ_TIMEOUT = 3000;

self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE).then(c => c.addAll(PRECACHE)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k.startsWith('hbr-') && k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', event => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return; // Werbung, Cookie-Banner usw. nicht anfassen

  if (req.mode === 'navigate') {
    event.respondWith(seite(event));
  } else if (url.pathname.startsWith('/assets/') || url.pathname.endsWith('/manifest.webmanifest')) {
    event.respondWith(datei(req));
  }
});

// Seite: frische Fassung aus dem Netz, bei schlechtem oder fehlendem Netz die gespeicherte
async function seite(event) {
  const req = event.request;
  const cache = await caches.open(CACHE);
  const netz = fetch(req).then(res => {
    if (res.ok && res.type === 'basic' && !res.redirected) cache.put(new URL(req.url).pathname, res.clone());
    return res;
  });
  event.waitUntil(netz.catch(() => {}));

  const gespeichert = () => cache.match(req, { ignoreSearch: true });
  const timeout = new Promise(resolve => setTimeout(resolve, NETZ_TIMEOUT));
  try {
    const res = await Promise.race([netz, timeout.then(gespeichert)]);
    if (res) return res;
    return await netz;
  } catch (e) {
    return (await gespeichert()) || (await cache.match((new URL(req.url).pathname.match(/^\/(en|us)\//) || ['/'])[0])) || Response.error();
  }
}

// Datei: aus dem Speicher, sonst Netz (und merken)
async function datei(req) {
  const cache = await caches.open(CACHE);
  const hit = await cache.match(req);
  if (hit) return hit;
  const res = await fetch(req);
  if (res.ok && res.type === 'basic') cache.put(req, res.clone());
  return res;
}
