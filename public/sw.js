// Capacity Connect Service Worker
// Version: update this when changing cache strategy
const CACHE_VERSION = 'v9';
const STATIC_CACHE = `capacity-static-${CACHE_VERSION}`;
const DYNAMIC_CACHE = `capacity-dynamic-${CACHE_VERSION}`;
const API_CACHE = `capacity-api-${CACHE_VERSION}`;

// Assets to cache on install (app shell)
const STATIC_ASSETS = [
  '/',
  '/index.html',
  '/manifest.json',
  '/favicon.svg',
];

// Cache strategies
const CACHE_STRATEGIES = {
  // Cache first for static assets
  static: async (request, cache) => {
    const cached = await cache.match(request);
    if (cached) return cached;
    try {
      const response = await fetch(request);
      if (response.ok) cache.put(request, response.clone());
      return response;
    } catch {
      return new Response('Offline', { status: 503 });
    }
  },

  // Network first for API calls
  api: async (request, cache) => {
    try {
      const response = await fetch(request);
      if (response.ok) cache.put(request, response.clone());
      return response;
    } catch {
      const cached = await cache.match(request);
      return cached || new Response(JSON.stringify({ error: 'Offline' }), {
        status: 503,
        headers: { 'Content-Type': 'application/json' },
      });
    }
  },

  // Stale while revalidate for dynamic content
  dynamic: async (request, cache) => {
    const cached = await cache.match(request);
    const fetchPromise = fetch(request).then((response) => {
      if (response.ok) cache.put(request, response.clone());
      return response;
    }).catch(() => cached);
    return cached || fetchPromise;
  },
};

// Install: cache static assets
self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(STATIC_CACHE).then((cache) => cache.addAll(STATIC_ASSETS))
  );
  self.skipWaiting();
});

// Activate: clean old caches
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((key) => ![STATIC_CACHE, DYNAMIC_CACHE, API_CACHE].includes(key))
          .map((key) => caches.delete(key))
      )
    )
  );
  self.clients.claim();
});

// Fetch: route requests to appropriate strategy
self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);

  // Skip non-GET requests
  if (request.method !== 'GET') return;

  // Skip Supabase realtime (WebSocket)
  if (url.pathname.includes('/realtime') || url.pathname.includes('/websocket')) return;

  // Skip auth endpoints (must be fresh)
  if (url.pathname.includes('/auth/')) return;

  // API calls: network first
  if (url.pathname.startsWith('/rest/v1/') || url.pathname.startsWith('/rpc/')) {
    event.respondWith(CACHE_STRATEGIES.api(request, caches.open(API_CACHE)));
    return;
  }

  // Never cache the service worker itself (must stay updateable)
  if (url.pathname === '/sw.js') {
    event.respondWith(fetch(request));
    return;
  }

  // Static assets: cache first
  if (
    request.destination === 'script' ||
    request.destination === 'style' ||
    request.destination === 'font' ||
    request.destination === 'image' ||
    url.pathname.endsWith('.js') ||
    url.pathname.endsWith('.css') ||
    url.pathname.endsWith('.woff2') ||
    url.pathname.endsWith('.svg') ||
    url.pathname.endsWith('.png') ||
    url.pathname.endsWith('.jpg') ||
    url.pathname.endsWith('.ico')
  ) {
    event.respondWith(CACHE_STRATEGIES.static(request, caches.open(STATIC_CACHE)));
    return;
  }

  // HTML/navigation: network first (avoids stale index.html after deploy), cache fallback for offline
  if (request.mode === 'navigate' || request.destination === 'document') {
    event.respondWith(CACHE_STRATEGIES.api(request, caches.open(DYNAMIC_CACHE)));
    return;
  }

  // Default: network first
  event.respondWith(CACHE_STRATEGIES.api(request, caches.open(DYNAMIC_CACHE)));
});

// Background sync for offline mutations
self.addEventListener('sync', (event) => {
  if (event.tag === 'sync-mutations') {
    event.waitUntil(syncMutations());
  }
});

async function syncMutations() {
  const db = await openIndexedDB();
  const mutations = await db.getAll('pendingMutations');
  for (const mutation of mutations) {
    try {
      await fetch(mutation.url, mutation.options);
      await db.delete('pendingMutations', mutation.id);
    } catch {
      // Keep for next sync
    }
  }
}

// IndexedDB helper for offline mutation queue
function openIndexedDB() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open('CapacityConnectOffline', 1);
    request.onupgradeneeded = () => {
      request.result.createObjectStore('pendingMutations', { keyPath: 'id', autoIncrement: true });
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

// Push notifications (when enabled)
self.addEventListener('push', (event) => {
  if (!event.data) return;
  const data = event.data.json();
  event.waitUntil(
    self.registration.showNotification(data.title, {
      body: data.body,
      icon: '/icons/icon-192.png',
      badge: '/icons/icon-72.png',
      data: data.url,
      actions: data.actions || [],
    })
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  if (event.action === 'open' || !event.action) {
    event.waitUntil(clients.openWindow(event.notification.data?.url || '/'));
  }
});