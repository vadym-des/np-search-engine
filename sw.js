/**
 * Service Worker для "Пошук відділень Нова Пошта & Укрпошта"
 * Версія: v2.0.12
 * Забезпечує миттєве оновлення (skipWaiting + clients.claim) та офлайн-доступ.
 */

const CACHE_VERSION = 'v2.0.12';
const CACHE_NAME = 'np-search-cache-v2.0.12';

// Ресурси для попереднього кешування з версіонуванням
const PRECACHE_ASSETS = [
  './',
  './index.html',
  './styles.css?v=2.0.12',
  './favicon.svg?v=2.0.12',
  './data/branches.fast.js?v=2.0.12',
  './data/ukrposhta_branches.js?v=2.0.12',
  './data/all_settlements.js?v=2.0.12',
  './data/crm_settlements.js?v=2.0.12',
  './data/fuzzySearch.js?v=2.0.12',
  './worker/search.worker.js?v=2.0.12',
  './app.js?v=2.0.12'
];

// Встановлення: попереднє кешування ресурсів
self.addEventListener('install', (event) => {
  // Якщо це перше встановлення (немає активного воркера) — активуємось одразу
  if (!self.registration.active) {
    self.skipWaiting();
  }
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => {
      return cache.addAll(PRECACHE_ASSETS).catch((err) => {
        console.warn('[SW] Помилка попереднього кешування:', err);
      });
    })
  );
});

// Активація: захоплюємо всі активні клієнти (clients.claim) та видаляємо старі кеші
self.addEventListener('activate', (event) => {
  event.waitUntil(
    Promise.all([
      self.clients.claim(),
      caches.keys().then((keys) => {
        return Promise.all(
          keys.map((key) => {
            if (key !== CACHE_NAME) {
              console.log('[SW] Видалення застарілого кешу:', key);
              return caches.delete(key);
            }
          })
        );
      })
    ])
  );
});

// Примусова команда пропуску черги очікування
self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});

// Обробка запитів:
// 1. Для навігації (HTML) -> Network First (щоб користувач завжди бачив новий білд)
// 2. Для статичних ресурсів (CSS, JS, SVG) -> Stale-While-Revalidate з версійними URL
// 3. Для зовнішніх API / карт -> Network Only з fallback
self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);

  // Прямий пропуск зовнішніх запитів аналітики (Google Analytics / Google Tag Manager / Microsoft Clarity / Google Apps Script) повз кеш
  if (
    url.hostname.includes('google-analytics.com') ||
    url.hostname.includes('googletagmanager.com') ||
    url.hostname.includes('clarity.ms') ||
    url.hostname.includes('script.google.com') ||
    url.hostname.includes('script.googleusercontent.com')
  ) {
    return;
  }

  // HTML навігація — завжди Network First з обходом дискового HTTP-кешу
  if (req.mode === 'navigate' || req.headers.get('accept')?.includes('text/html')) {
    event.respondWith(
      fetch(req.url, { cache: 'no-cache' })
        .then((response) => {
          if (response && response.status === 200) {
            const clone = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(req, clone));
          }
          return response;
        })
        .catch(() => caches.match(req).then((cached) => cached || caches.match('./index.html')))
    );
    return;
  }

  // Локальні ресурси додатку (того ж origin)
  if (url.origin === self.location.origin) {
    // Імутабельні версійні ресурси (?v=...) -> Cache-First (0 зайвих фонових завантажень 30+ МБ)
    if (url.searchParams.has('v')) {
      event.respondWith(
        caches.match(req).then((cached) => {
          if (cached) return cached;
          return fetch(req).then((networkResponse) => {
            if (networkResponse && networkResponse.status === 200) {
              const clone = networkResponse.clone();
              caches.open(CACHE_NAME).then((cache) => cache.put(req, clone));
            }
            return networkResponse;
          });
        })
      );
      return;
    }

    // Неверсійні локальні ресурси -> Stale-While-Revalidate
    event.respondWith(
      caches.match(req).then((cached) => {
        const fetchPromise = fetch(req)
          .then((networkResponse) => {
            if (networkResponse && networkResponse.status === 200) {
              const clone = networkResponse.clone();
              caches.open(CACHE_NAME).then((cache) => cache.put(req, clone));
            }
            return networkResponse;
          })
          .catch(() => {
            // Офлайн режим: запит не вдався, сподіваємось на кеш
          });

        return cached || fetchPromise;
      })
    );
  }
});
