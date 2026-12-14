// Capacity Connect Service Worker
// Bump CACHE_VERSION whenever cache strategy changes to purge stale bundles.
const CACHE_VERSION = 'v10';
const STATIC_CACHE = `capacity-static-${CACHE_VERSION}`;
const RUNTIME_CACHE = `capacity-runtime-${CACHE_VERSION}`;

// App-shell static assets (hashed bundles are cached by URL on first fetch).
// index.html is intentionally NOT precached to avoid stale SPA shells after deploy.
const STATIC_ASSETS = [
  '/manifest.json',
  '/favicon.svg',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(STATIC_CACHE).then((cache) => cache.addAll(STATIC_ASSETS))
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(
      keys
        .filter((key) => key !== STATIC_CACHE && key !== RUNTIME_CACHE)
        .map((key) => caches.delete(key))
    );
    await self.clients.claim();
  })());
});

// Allow the app to clear runtime caches on sign-out so sessions never collide.
self.addEventListener('message', (event) => {
  const data = event.data;
  if (!data || typeof data !== 'object') return;

  if (data.type === 'CLEAR_RUNTIME_CACHES') {
    event.waitUntil((async () => {
      const keys = await caches.keys();
      await Promise.all(
        keys
          .filter((key) => key.startsWith('capacity-'))
          .map((key) => caches.delete(key))
      );
    })());
  }

  if (data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);

  // Never intercept cross-origin requests (Supabase REST/Auth/RPC/Storage,
  // fonts, analytics, etc.). Let the browser handle them directly.
  if (url.origin !== self.location.origin) return;

  // Always fetch the service worker fresh.
  if (url.pathname === '/sw.js') {
    event.respondWith(fetch(request, { cache: 'no-store' }));
    return;
  }

  // Never serve stale HTML. Network-first with no-store; offline falls back to
  // the last cached navigation response only if one exists (never written for /).
  if (request.mode === 'navigate' || request.destination === 'document') {
    event.respondWith((async () => {
      try {
        return await fetch(request, { cache: 'no-store' });
      } catch {
        const cache = await caches.open(RUNTIME_CACHE);
        const cached = await cache.match(request);
        return cached || new Response('Offline', { status: 503, headers: { 'Content-Type': 'text/plain' } });
      }
    })());
    return;
  }

  // Static assets (hashed JS/CSS/fonts/images): cache-first.
  if (
    request.destination === 'script' ||
    request.destination === 'style' ||
    request.destination === 'font' ||
    request.destination === 'image' ||
    /\.(?:js|css|woff2?|svg|png|jpg|jpeg|ico|webp)$/.test(url.pathname)
  ) {
    event.respondWith((async () => {
      const cache = await caches.open(STATIC_CACHE);
      const cached = await cache.match(request);
      if (cached) return cached;
      try {
        const response = await fetch(request);
        if (response.ok) cache.put(request, response.clone());
        return response;
      } catch {
        return new Response('Offline', { status: 503 });
      }
    })());
    return;
  }

  // Default for same-origin GETs (manifest etc.): network-first, runtime cache.
  event.respondWith((async () => {
    const cache = await caches.open(RUNTIME_CACHE);
    try {
      const response = await fetch(request);
      if (response.ok) cache.put(request, response.clone());
      return response;
    } catch {
      const cached = await cache.match(request);
      return cached || new Response('Offline', { status: 503 });
    }
  })());
});
// Push notifications (optional; no-op when no subscription/payload configured)
self.addEventListener('push', (event) => {
  if (!event.data) return;
  let data = {};
  try { data = event.data.json(); } catch { data = { title: 'Capacity Connect', body: event.data.text() }; }
  event.waitUntil(
    self.registration.showNotification(data.title || 'Capacity Connect', {
      body: data.body || '',
      icon: '/icons/icon-192.png',
      badge: '/icons/icon-72.png',
      data: data.url || '/',
      actions: data.actions || [],
    })
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const target = (event.notification && event.notification.data) || '/';
  event.waitUntil(clients.openWindow(target));
});
