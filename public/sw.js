// Service worker: (1) shows push notifications, (2) offline fallback page.
// Pages are always loaded from the network, so every website update shows up in the app immediately.
const OFFLINE = '/offline.html', CACHE = 'stdmsis-v1';
self.addEventListener('install', e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll([OFFLINE, '/icon-192.png', '/badge-96.png'])).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => { if (e.request.mode === 'navigate') e.respondWith(fetch(e.request).catch(() => caches.match(OFFLINE))); });
// push message from the server (lib/push.js): { data: { title, body, link } }
self.addEventListener('push', e => {
  let p = {}; try { p = e.data ? e.data.json() : {}; } catch { p = { title: 'নোটিফিকেশন', body: e.data ? e.data.text() : '' }; }
  const n = p.notification || p.data || p, link = n.link || (p.data && p.data.link) || '/student';
  e.waitUntil(self.registration.showNotification(n.title || 'নোটিফিকেশন', { body: n.body || '', icon: '/icon-192.png', badge: '/badge-96.png', lang: 'bn', vibrate: [120, 60, 120], timestamp: Date.now(), data: { link } }));
});
// tapping a notification opens / focuses the app
self.addEventListener('notificationclick', e => {
  e.notification.close(); let u = new URL((e.notification.data && e.notification.data.link) || '/student', self.location.origin); if (u.origin !== self.location.origin) u = new URL('/student', self.location.origin); const url = u.href; // only same-site links
  e.waitUntil(clients.matchAll({ type: 'window', includeUncontrolled: true }).then(ws => { for (const w of ws) if (w.url.startsWith(self.location.origin) && 'focus' in w) { w.navigate(url).catch(() => { }); return w.focus(); } return clients.openWindow(url); }));
});
