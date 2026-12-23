// Guarda os arquivos do app neste aparelho para ele abrir sem internet.
// Os dados (Supabase) não passam por aqui: o app guarda a cópia deles por conta própria.
const CACHE = 'manutencao-v1';
const FILES = [
  './', 'index.html', 'app.js', 'config.js', 'manifest.webmanifest',
  'vendor/supabase-2.120.0.js',
  'icons/icon-192.png', 'icons/icon-512.png', 'icons/apple-touch-icon.png', 'icons/favicon-32.png'
];
const FONTS = ['https://fonts.googleapis.com', 'https://fonts.gstatic.com'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k.startsWith('manutencao-') && k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  const own = url.origin === location.origin;
  const font = FONTS.includes(url.origin);
  if (!own && !font) return; // Supabase e outros: sempre direto pela internet

  if (font) {
    // Fontes: usa a cópia guardada e atualiza em segundo plano.
    e.respondWith(caches.open(CACHE).then(async c => {
      const hit = await c.match(req);
      const net = fetch(req).then(r => { if (r.ok || r.type === 'opaque') { const copy = r.clone(); c.put(req, copy); } return r; }).catch(() => hit);
      return hit || net;
    }));
    return;
  }

  // Arquivos do app: tenta a internet primeiro (para receber atualizações) e,
  // sem conexão, usa a cópia guardada.
  e.respondWith(
    fetch(req)
      .then(r => { if (r.ok) { const copy = r.clone(); caches.open(CACHE).then(c => c.put(req, copy)); } return r; })
      .catch(async () => (await caches.match(req, { ignoreSearch: true })) ||
                         (req.mode === 'navigate' ? caches.match('index.html') : Response.error()))
  );
});
