/* ED - PULSO — service worker (offline). Aumente CACHE_VERSION a cada publicação. */
const CACHE_VERSION = 'pulso-v12';
const SHELL = [
  './', './index.html', './styles.css', './clinical-form.css', './adrenaline-alert.css',
  './undo-toast.css', './melhorias.css', './session-extras.js', './melhorias.js', './metronomo.js', './register-sw.js',
  './script.js', './evolution.js', './manifest.webmanifest',
  './icons/pulso-coral-v2-180.png', './icons/pulso-coral-v2-192.png',
  './icons/pulso-coral-v2-512.png', './icons/pulso-coral-v2-1024.png'
];

self.addEventListener('install', (event) => {
  // Sem skipWaiting automático: a versão nova só assume quando o usuário tocar em "Atualizar".
  event.waitUntil(caches.open(CACHE_VERSION).then((c) => c.addAll(SHELL.map((u) => new Request(u, { cache: 'reload' })))));
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') self.skipWaiting();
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
    // Sempre a página guardada junto com os arquivos da mesma versão; rede só se faltar.
    event.respondWith(caches.match('./index.html').then((c) => c || fetch(req)));
    return;
  }
  // Arquivos do app e fontes: cópia guardada primeiro; busca na rede e guarda se ainda não existir.
  event.respondWith(
    caches.match(req, { ignoreSearch: true }).then((cached) => cached || fetch(req).then((res) => {
      if (res && (res.ok || res.type === 'opaque')) {
        const copy = res.clone();
        caches.open(CACHE_VERSION).then((c) => c.put(req, copy));
      }
      return res;
    }))
  );
});
