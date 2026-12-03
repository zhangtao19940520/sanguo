// Only serves resources explicitly verified and stored by the startup loader.
// HTML and application code always use the network's normal update behavior.
const RESOURCE_CACHE = 'sgby-resources-v1';
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', event => event.waitUntil(self.clients.claim()));
self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.headers.has('X-SGBY-Resource-Download')) return;
  if (request.method !== 'GET' || new URL(request.url).origin !== self.location.origin) return;
  if (!/\.(jpg|jpeg|png|webp|svg|mp3|ogg|wav|woff2|json)$/.test(new URL(request.url).pathname)) return;
  if (new URL(request.url).pathname.endsWith('/resource-manifest.json')) return;
  event.respondWith((async () => {
    let hit;
    try { hit = await (await caches.open(RESOURCE_CACHE)).match(request); } catch { /* Browser storage unavailable. */ }
    if (!hit) return fetch(request);
    const range = request.headers.get('Range');
    if (!range) return hit;
    // Music playback and seeking commonly request a byte range, even at startup.
    const match = /^bytes=(\d*)-(\d*)$/.exec(range);
    if (!match || (!match[1] && !match[2])) return fetch(request);
    const blob = await hit.blob();
    const start = match[1] ? Number(match[1]) : Math.max(0, blob.size - Number(match[2]));
    const end = match[1] && match[2] ? Math.min(Number(match[2]), blob.size - 1) : blob.size - 1;
    if (start >= blob.size || start > end) return new Response(null, { status: 416, headers: { 'Content-Range': `bytes */${blob.size}` } });
    const headers = new Headers(hit.headers);
    headers.set('Content-Range', `bytes ${start}-${end}/${blob.size}`);
    headers.set('Content-Length', String(end - start + 1));
    headers.set('Accept-Ranges', 'bytes');
    return new Response(blob.slice(start, end + 1), { status: 206, headers });
  })());
});
