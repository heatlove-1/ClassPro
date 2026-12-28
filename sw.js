/* 인터넷이 끊겨도 열리게 프로그램 파일만 보관한다. 학생 자료는 다루지 않는다. 늘 새 파일을 먼저 받는다. */
const C = 'classpro-app';
const FILES = ['./', 'index.html', 'app.css?v=1', 'engine.js?v=1', 'files.js?v=1', 'app.js?v=1', 'vendor/fflate.js', 'vendor/scrypt.js', 'vendor/xlsx.full.min.js', 'fonts/Pretendard-kr.woff2', 'icon.png', 'icon-192.png', 'manifest.webmanifest'];
self.addEventListener('install', e => { self.skipWaiting(); e.waitUntil(caches.open(C).then(c => c.addAll(FILES))); });
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(fetch(e.request).then(r => { if (r.ok) { const k = r.clone(); caches.open(C).then(c => c.put(e.request, k)); } return r; }).catch(() => caches.match(e.request).then(r => r || caches.match('index.html'))));
});
