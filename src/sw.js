// Service worker: keeps the files of the page, so it starts without a connection. The build fills in the two values.
// It never sees a project: the part of a link after the # is not in a request, and the shared projects are on another origin.
const PREFIX = 'fairshare-'; // other pages can live on the same origin, with caches of their own
const CACHE = `${PREFIX}__VERSION__`;
const FILES = ['__FILES__'];
const ANY = { ignoreVary: true }; // the same file, whichever headers asked for it

self.addEventListener('install', (e) => {
  self.skipWaiting();
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: 'reload' })))));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k.startsWith(PREFIX) && k !== CACHE).map((k) => caches.delete(k)))));
});

// The page itself comes from the network when there is one, so a new version shows at once; its files have a hash in their names.
self.addEventListener('fetch', (e) => {
  const { request } = e;
  if (request.method !== 'GET' || new URL(request.url).origin !== location.origin) return;
  if (request.mode === 'navigate') e.respondWith(fetch(request, { signal: AbortSignal.timeout(4000) }).catch(async () => (await caches.match('./', ANY)) ?? Response.error()));
  else e.respondWith(caches.match(request, ANY).then((hit) => hit ?? fetch(request)));
});
