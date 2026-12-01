// =========================================================
// Service Worker：離線快取（PWA）
// - App Shell：預先快取
// - CDN 函式庫、投影片、縮圖：首次使用後快取（cache-first）
// - 影片（Movies/*.mp4）：檔案過大，不快取，直接走網路（支援 Range 串流）
// =========================================================
const VERSION = 'aigc-classroom-v1';
const SHELL = [
  './', './index.html', './css/style.css',
  './js/main.js', './js/classroom.js', './js/people.js', './js/audio.js',
  './data/course.json', './manifest.webmanifest',
  './assets/brand/school-emblem.png', './assets/brand/course-logo.png', './assets/brand/course-logo-256.png',
  './assets/icons/icon-192.png', './assets/icons/icon-512.png',
];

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
  if (url.pathname.endsWith('.mp4') || req.headers.has('range')) return; // 影片直接走網路

  // 頁面與程式：network-first（確保更新），離線時用快取
  if (url.origin === location.origin && /\.(html|js|css|json|webmanifest)$|\/$/.test(url.pathname)) {
    e.respondWith(fetch(req).then((res) => { const cp = res.clone(); caches.open(VERSION).then((c) => c.put(req, cp)); return res; }).catch(() => caches.match(req).then((r) => r || caches.match('./index.html'))));
    return;
  }
  // 圖片、字型、CDN：cache-first
  e.respondWith(caches.match(req).then((hit) => hit || fetch(req).then((res) => {
    if (res.ok || res.type === 'opaque') { const cp = res.clone(); caches.open(VERSION).then((c) => c.put(req, cp)); }
    return res;
  })));
});
