// Lets the app open without a signal. Stock numbers still need the internet (Supabase).
const CACHE = 'ff-stock-v1';
const SHELL = ['./', 'index.html', 'bill-reader.js', 'rate-logic.js', 'pricelist.js', 'pl-export.js', 'config.js', 'manifest.webmanifest', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/apple-touch-icon.png', 'icons/favicon-48.png', ...['chip', 'drywall', 'csk', 'truss', 'pan', 'hex'].map(n => `img/cat-${n}.webp`)];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)));
  self.skipWaiting();
});
self.addEventListener('activate', e => {
  // Only this app's own old copies. Other apps on the same address (suvagiyaabhi111-tech.github.io) keep their caches.
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k.startsWith('ff-stock-') && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});

// Network first, so a new version or a new config.js shows up on the next open. If the network is down or slow (4 s), use the saved copy.
// no-cache = ask the server whether the file changed. Without it GitHub Pages lets the browser keep a page for 10 minutes.
const fresh = req => new Promise((ok, fail) => {
  const timer = setTimeout(fail, 4000);
  fetch(req, { cache: 'no-cache' }).then(res => { clearTimeout(timer); ok(res); }, err => { clearTimeout(timer); fail(err); });
});

self.addEventListener('fetch', e => {
  const req = e.request, url = new URL(req.url);
  const fonts = url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com';
  if (req.method !== 'GET' || (url.origin !== location.origin && !fonts)) return; // Supabase and library calls go straight to the network
  e.respondWith(
    fresh(req).then(res => {
      if (res.ok) { const copy = res.clone(); caches.open(CACHE).then(c => c.put(req, copy)); }
      return res;
    }).catch(() => caches.match(req).then(hit => hit || (req.mode === 'navigate' ? caches.match('index.html') : Response.error())))
  );
});
