// ================================================================
// sw.js - Italiano (محسّن - Cache First + Smart Notifications)
// ================================================================

const CACHE = 'italiano-v1';
const ASSETS = [
  './',
  './index.html',
  './icon-512.png',
  'https://fonts.googleapis.com/css2?family=Cairo:wght@300;400;600;700;900&display=swap'
];

// ── Install ──
self.addEventListener('install', e => {
  e.waitUntil(
    caches.open(CACHE).then(c => c.addAll(ASSETS).catch(() => {}))
  );
  self.skipWaiting();
});

// ── Activate ──
self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys().then(keys =>
      Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k)))
    )
  );
  self.clients.claim();
});

// ── Fetch: Cache-First للأصول الثابتة ──
self.addEventListener('fetch', e => {
  const url = e.request.url;
  if (url.includes('firebase') || url.includes('workers.dev') || url.includes('googleapis.com/identitytoolkit')) return;
  if (url.includes('firebaseio.com')) return;
  e.respondWith(
    caches.match(e.request).then(cached => {
      if (cached) return cached;
      return fetch(e.request).then(r => {
        if (r && r.status === 200) {
          const clone = r.clone();
          caches.open(CACHE).then(c => c.put(e.request, clone));
        }
        return r;
      }).catch(() => cached);
    })
  );
});

// ── vibrate patterns حسب الحالة ──
function getVibrate(status) {
  switch(status) {
    case 'قيد التحضير': return [100, 50, 100, 50, 100];        // ثلاث نقرات سريعة
    case 'جاهز':        return [200, 100, 200, 100, 400];       // نقرتين وطويلة
    case 'تم التوصيل': return [400, 100, 200];                  // طويلة قصيرة
    case 'ملغي':        return [100, 200, 100];                  // خفيف
    default:            return [200, 100, 200];
  }
}

// ── Push Notification ──
self.addEventListener('push', e => {
  let data = {};
  try { data = e.data ? e.data.json() : {}; }
  catch { data = { title: 'Italiano', body: e.data ? e.data.text() : 'إشعار جديد' }; }

  const title   = data.title || 'Italiano 🍽️';
  const status  = data.status || '';
  const options = {
    body:    data.body || '',
    icon:    '/icon-512.png',
    badge:   '/icon-512.png',
    tag:     'italiano-' + (data.orderId || Date.now()),
    data:    { url: data.url || '/', status, orderId: data.orderId || '' },
    vibrate: getVibrate(status),
    dir:     'rtl',
    lang:    'ar',
    requireInteraction: false,
  };
  e.waitUntil(self.registration.showNotification(title, options));
});

// ── Notification Click — يفتح التطبيق ويبعتله الـ status يشغّل الصوت ──
self.addEventListener('notificationclick', e => {
  e.notification.close();
  const { url, status, orderId } = e.notification.data || {};
  const targetUrl = url || '/';

  e.waitUntil(
    clients.matchAll({ type: 'window', includeUncontrolled: true }).then(list => {
      // لو التطبيق مفتوح — focus وبعتله message يشغّل الصوت
      for (const client of list) {
        if (client.url.includes(self.location.origin) && 'focus' in client) {
          client.focus();
          // بعت الـ status للتطبيق يشغّل الصوت المناسب
          if (status) client.postMessage({ type: 'PLAY_STATUS_SOUND', status, orderId });
          return;
        }
      }
      // لو مفتوحش — افتحه وهو هيشغّل الصوت لما يفتح
      if (clients.openWindow) {
        return clients.openWindow(targetUrl + (status ? `?notif_status=${encodeURIComponent(status)}` : ''));
      }
    })
  );
});
