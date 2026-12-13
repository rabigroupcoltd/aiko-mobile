/* Aiko customer web app — service worker.
 *
 * Keeps the app shell loading on a flaky connection:
 *  - hashed build files (/_expo/static/…) never change, so cache-first;
 *  - page loads are network-first, falling back to the cached shell offline;
 *  - API calls, map tiles and everything cross-origin are never cached.
 *  - web push (Firebase Cloud Messaging): see the push handlers at the end.
 */
const VERSION = 'aiko-web-v2';
const SHELL = ['/', '/manifest.webmanifest', '/icons/icon-192.png', '/icons/apple-touch-icon.png'];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(VERSION)
      .then((cache) => cache.addAll(SHELL))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((key) => key !== VERSION).map((key) => caches.delete(key))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  // Single-page app: every navigation is the same shell.
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then((response) => {
          const copy = response.clone();
          caches.open(VERSION).then((cache) => cache.put('/', copy));
          return response;
        })
        .catch(() => caches.match('/')),
    );
    return;
  }

  if (url.pathname.startsWith('/_expo/static/') || url.pathname.startsWith('/assets/') || url.pathname.startsWith('/icons/')) {
    event.respondWith(
      caches.match(request).then(
        (cached) =>
          cached ||
          fetch(request).then((response) => {
            if (response.ok) {
              const copy = response.clone();
              caches.open(VERSION).then((cache) => cache.put(request, copy));
            }
            return response;
          }),
      ),
    );
  }
});

/* ── Web push ────────────────────────────────────────────────────────────────
 * The backend sends data-only FCM messages: { type, title, body, tag,
 * orderId, callId, requireInteraction, … } (see buildWebMessage in the API's
 * push.service.ts). No Firebase import needed: FCM delivers through the
 * standard Push API, and the page uses this registration to get its token.
 * While an app window has focus the socket has already updated it, so stay
 * quiet; otherwise show a notification.
 */
self.addEventListener('push', (event) => {
  let payload = {};
  try {
    payload = event.data ? event.data.json() : {};
  } catch (e) {
    payload = {};
  }
  const data = payload.data || {};
  const fallback = payload.notification || {};
  const title = data.title || fallback.title;
  if (!title) return;

  const isCall = data.type === 'CALL_INCOMING';
  const options = {
    body: data.body || fallback.body || '',
    tag: data.tag || undefined,
    renotify: Boolean(data.tag),
    requireInteraction: data.requireInteraction === 'true',
    icon: '/icons/icon-192.png',
    badge: '/icons/icon-192.png',
    vibrate: isCall ? [400, 200, 400, 200, 400] : [200],
    data,
  };

  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((windows) => {
      const inUse = windows.some((client) => client.focused);
      // A call still rings in the page itself; anything else the socket already showed.
      if (inUse) return undefined;
      return self.registration.showNotification(title, options);
    }),
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const data = event.notification.data || {};

  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((windows) => {
      const existing = windows.find((client) => new URL(client.url).origin === self.location.origin);
      if (existing) {
        existing.postMessage({ type: 'aiko:push-open', data });
        return existing.focus();
      }
      // No window open: the app reads ?push=… on start (getInitialPushNotification).
      return self.clients.openWindow('/?push=' + encodeURIComponent(JSON.stringify(data)));
    }),
  );
});
