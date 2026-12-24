// Lets the site open with no signal. Every file is still taken from the network
// first, so edits show up right away; the saved copy is used only when the
// network fails or is slower than WAIT_MS.
const CACHE = 'carols-v1';
const WAIT_MS = 4000;
const FILES = ['./', 'data.json', 'signup.html', 'logo.png', 'logo-white.png', 'apple-touch-icon.png'];
// Carols added by anyone (public). Stars and sign-ups are never saved here.
const ADDED_CAROLS = 'https://rbcsf-carols.elevateandcode.workers.dev/submissions';

const abs = (f) => new URL(f, self.registration.scope).href;

self.addEventListener('install', (e) => {
    e.waitUntil((async () => {
        const cache = await caches.open(CACHE);
        await cache.addAll(FILES.map(f => new Request(abs(f), { cache: 'reload' })));
        try {
            const res = await fetch(ADDED_CAROLS);
            if (res.ok) await cache.put(ADDED_CAROLS, res);
        } catch (err) { /* the main songs are enough */ }
        await self.skipWaiting();
    })());
});

self.addEventListener('activate', (e) => {
    e.waitUntil((async () => {
        for (const k of await caches.keys()) if (k.startsWith('carols-') && k !== CACHE) await caches.delete(k);
        await self.clients.claim();
    })());
});

// The address a request is saved under (without ?t=… or ?edit), or null to leave it alone
function savedAs(request) {
    if (request.method !== 'GET' || request.headers.has('Authorization')) return null;
    const url = new URL(request.url);
    url.search = '';
    url.hash = '';
    if (url.href === ADDED_CAROLS) return url.href;
    if (url.href === abs('index.html')) return abs('./');
    return FILES.some(f => abs(f) === url.href) ? url.href : null;
}

self.addEventListener('fetch', (e) => {
    const key = savedAs(e.request);
    if (!key) return;

    const network = (async () => {
        const res = await fetch(e.request.url, { cache: 'no-cache' });
        if (res.ok) {
            const copy = res.clone();
            await (await caches.open(CACHE)).put(key, copy).catch(() => {});
        }
        return res;
    })();
    e.waitUntil(network.catch(() => {}));

    e.respondWith((async () => {
        const saved = await (await caches.open(CACHE)).match(key);
        if (!saved) return network;
        const wait = new Promise(done => setTimeout(() => done(saved), WAIT_MS));
        return Promise.race([network.then(r => r.ok ? r : saved, () => saved), wait]);
    })());
});
