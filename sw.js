// DentaVerse Service Worker — يجعل التطبيق قابلاً للتثبيت وأسرع في الزيارات التالية
const VERSION = 'dv-v18';
const SHELL = ['/', '/index.html', '/styles.css', '/manifest.json', '/icon-192.png'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  // لا نخزّن طلبات الذكاء الاصطناعي ولا Supabase (بيانات حية)
  if (url.pathname.startsWith('/api/') || url.hostname.endsWith('supabase.co')) return;

  // مكتبات CDN ثابتة الإصدار: من الذاكرة أولاً
  if (url.hostname === 'cdn.jsdelivr.net' || url.hostname.includes('fonts.g')) {
    e.respondWith(caches.match(req).then((hit) => hit || fetch(req).then((res) => {
      if (res.ok || res.type === 'opaque') { const copy = res.clone(); caches.open(VERSION).then((c) => c.put(req, copy)); }
      return res;
    })));
    return;
  }
  // ملفات التطبيق: من الشبكة أولاً (لتصل التحديثات فوراً)، والذاكرة عند انقطاع الإنترنت
  if (url.origin === self.location.origin) {
    e.respondWith(fetch(req).then((res) => {
      if (res.ok) { const copy = res.clone(); caches.open(VERSION).then((c) => c.put(req, copy)); }
      return res;
    }).catch(() => caches.match(req).then((hit) => hit || caches.match('/'))));
  }
});
