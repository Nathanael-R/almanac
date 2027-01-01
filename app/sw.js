// Keeps a copy of everything you have opened, so the book works with no network and even with the server stopped.
const CACHE = 'almanac-44';
const SHELL = ['/', '/style.css', '/app.js', '/byok.js', '/util.js', '/render.js', '/run.js', '/py-worker.js', '/labs.js', '/book.js', '/build.js', '/practice.js', '/steps.js', '/pictures.js', '/explain.js', '/watch.js', '/ui.js', '/answer.js', '/icon.svg', '/app.webmanifest', '/vendor/marked/marked.esm.js',
  '/vendor/font-text/atkinson-hyperlegible-next-latin-wght-normal.woff2', '/vendor/font-text/atkinson-hyperlegible-next-latin-wght-italic.woff2', '/vendor/font-mono/atkinson-hyperlegible-mono-latin-wght-normal.woff2'];
self.addEventListener('install', (e) => {
  e.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    await cache.addAll(SHELL);
    const m = await (await fetch('/api/manifest')).json();
    await cache.addAll(['/api/manifest', '/api/project']);
    const urls = [...m.chapters.map((c) => c.url), ...m.projects.map((p) => p.url), ...m.builds.map((p) => p.url), ...m.steps.map((p) => p.url), ...(m.pictures || [])];
    for (let i = 0; i < urls.length; i += 24) await Promise.allSettled(urls.slice(i, i + 24).map((u) => cache.add(u)));
    self.skipWaiting();
  })());
});
// A new version starts a new cache, but keeps the large files that never change, such as Python itself.
self.addEventListener('activate', (e) => e.waitUntil((async () => {
  await self.clients.claim();
  const cache = await caches.open(CACHE);
  for (const name of (await caches.keys()).filter((n) => /^(?:almanac|fieldbook)-\d+$/.test(n) && n !== CACHE)) {
    const old = await caches.open(name);
    for (const req of await old.keys()) {
      const url = new URL(req.url);
      if ((url.pathname.startsWith('/vendor/') || url.origin !== location.origin) && !(await cache.match(req))) {
        const res = await old.match(req);
        if (res) await cache.put(req, res);
      }
    }
    await caches.delete(name);
  }
})()));
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || (url.origin !== location.origin && url.hostname !== 'cdn.jsdelivr.net')) return;
  const fixed = url.pathname.startsWith('/vendor/') || url.origin !== location.origin;
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const hit = await cache.match(e.request);
    if (fixed && hit) return hit;
    try {
      const res = await fetch(e.request);
      if (res.status === 200 && !url.pathname.startsWith('/api/repo/') && !/\.(mp4|webm)$/i.test(url.pathname)) cache.put(e.request, res.clone()).catch(() => {});
      return res;
    } catch (err) {
      if (hit) return hit;
      throw err;
    }
  })());
});
