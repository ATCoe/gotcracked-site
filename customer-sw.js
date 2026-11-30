/* GotCracked customer PWA: cache the public shell only. Repair accounts and APIs stay network-only. */
const CACHE_NAME = 'gotcracked-customer-shell-v19-execution-audit';
const PUBLIC_SHELL = [
  '/',
  '/index.html',
  '/request.html',
  '/appointment.html',
  '/pc-build.html',
  '/privacy.html',
  '/styles.css',
  '/hardening.css',
  '/customer-design.css?v=20261113-circuit-etchings1',
  '/customer-chat.css?v=20260924-human-handoff1',
  '/supabase.js?v=20260826-release3',
  '/app.js?v=20261128-customer-audit1',
  '/customer-chat.js?v=20261029-chat-recovery1',
  '/store-hours.js?v=20261029-form-recovery1',
  '/customer-pwa.js?v=20261030-draft-safe1',
  '/customer-pwa.js',
  '/assets/gotcracked-portal-logo.png',
  '/assets/customer-art/hero.webp',
  '/assets/customer-art/repair-tools.webp',
  '/assets/etchings/circuit-field.svg',
  '/assets/etchings/phone.svg',
  '/assets/etchings/tablet.svg',
  '/assets/etchings/computer.svg',
  '/assets/etchings/console.svg',
  '/assets/ui/pin.svg',
  '/assets/ui/repair.svg',
  '/assets/gotcracked-customer-app-icon-192.png?v=20260921-visual1',
  '/assets/gotcracked-customer-app-icon-512.png?v=20260921-visual1'
];

self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE_NAME).then(cache => cache.addAll(PUBLIC_SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(
    keys.filter(key => key.startsWith('gotcracked-customer-') && key !== CACHE_NAME).map(key => caches.delete(key))
  )).then(() => self.clients.claim()));
});

function isPrivateOrDynamic(url) {
  const route = url.pathname.replace(/\/+$/, '');
  return route === '/authorization' || route === '/authorization.html' || route === '/account' || route === '/account.html' || route === '/api' || route.startsWith('/api/') || route === '/functions' || route.startsWith('/functions/');
}

function isCacheableAsset(request, url) {
  if (request.method !== 'GET' || url.origin !== self.location.origin || isPrivateOrDynamic(url)) return false;
  return ['style', 'script', 'image', 'font'].includes(request.destination);
}

self.addEventListener('fetch', event => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);

  // Session-bearing account traffic, Supabase calls, and external resources must never be stored offline.
  if (url.origin !== self.location.origin || isPrivateOrDynamic(url)) return;

  if (request.mode === 'navigate') {
    event.respondWith(fetch(request).catch(async () => {
      const cache = await caches.open(CACHE_NAME);
      return cache.match(url.pathname === '/' ? '/' : '/index.html');
    }));
    return;
  }

  if (!isCacheableAsset(request, url)) return;
  event.respondWith(caches.match(request).then(cached => {
    const network = fetch(request).then(response => {
      if (response.ok && response.type === 'basic') {
        void caches.open(CACHE_NAME).then(cache => cache.put(request, response.clone())).catch(() => {});
      }
      return response;
    }).catch(error => { if (cached) return cached; throw error; });
    return cached || network;
  }));
});

