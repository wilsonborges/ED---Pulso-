/* ED - PULSO — service worker (offline). Aumente CACHE_VERSION a cada publicação. */
const CACHE_VERSION = 'pulso-v2';
const SHELL = [
  './', './index.html', './styles.css', './clinical-form.css', './adrenaline-alert.css', './undo-toast.css', './session-extras.js', './register-sw.js',
  './script.js', './evolution.js', './manifest.webmanifest',
  './icons/pulso-coral-v2-180.png', './icons/pulso-coral-v2-192.png',
  './icons/pulso-coral-v2-512.png', './icons/pulso-coral-v2-1024.png'
];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE_VERSION).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE_VERSION).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  const isFont = url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com';
  if (url.origin !== self.location.origin && !isFont) return;

  if (req.mode === 'navigate') {
    // Páginas: rede primeiro, cache se estiver offline.
    event.respondWith(
      fetch(req).then((res) => {
        const copy = res.clone();
        caches.open(CACHE_VERSION).then((c) => c.put('./index.html', copy));
        return res;
      }).catch(() => caches.match('./index.html'))
    );
    return;
  }
  // Demais arquivos e fontes: cache primeiro, atualiza em segundo plano.
  event.respondWith(
    caches.match(req, { ignoreSearch: true }).then((cached) => {
      const net = fetch(req).then((res) => {
        if (res && (res.ok || res.type === 'opaque')) {
          const copy = res.clone();
          caches.open(CACHE_VERSION).then((c) => c.put(req, copy));
        }
        return res;
      }).catch(() => cached);
      return cached || net;
    })
  );
});
