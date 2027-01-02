// Service worker: cache del shell para usar ZoCo sin internet
const CACHE = 'zoco-shell-v287';
const SHELL = [
  '/',
  '/index.html',
  '/chat.html',
  '/landing.html',
  '/demo.html',
  '/js/demo-data.js',
  '/js/views-landing.js',
  '/css/landing.css',
  '/js/catalog-abarrotes.js',
  '/js/catalog-farmacia.js',
  '/js/catalog-papeleria.js',
  '/css/tokens.css',
  '/css/app.css',
  '/css/affiliate-library.css',
  '/js/app.js',
  '/js/store.js',
  '/js/ui.js',
  '/js/views-pos.js',
  '/js/views-simple.js',
  '/js/views-simple.js?v=4',
  '/js/views-accounting.js',
  '/js/accounting-workspace.js',
  '/js/fiscal-2027.js',
  '/js/fiscal-ui.js',
  '/js/accounting-core.js',
  '/css/accounting.css',
  '/css/accounting.css?v=4',
  '/css/simple.css',
  '/css/simple.css?v=4',
  '/assets/landing-3/zoco-z.svg',
  '/js/app.js?v=2.93.54',
  '/js/views-food.js',
  '/js/views-laundry.js',
  '/js/qr.js',
  '/js/catalog-lavanderia.js',
  '/js/views-beauty.js',
  '/js/views-food-service.js',
  '/js/views-integrations.js',
  '/js/sync.js',
  '/js/auth.js',
  '/js/affiliate-program.js',
  '/js/notify.js',
  '/js/install.js',
  '/js/update.js',
  '/js/giro-selector.js',
  '/version.json',
  '/js/views-admin.js',
  '/js/views-white-background.js',
  '/js/views-shoe-scanner.js',
  '/js/shoe-label-parser.js',
  '/js/shoe-label-vision.js',
  '/js/shoe-label-ai.js',
  '/js/shoe-inventory-batch.js',
  '/js/shoe-label-motion.js',
  '/js/white-background-worker.js',
  '/js/camera.js',
  '/js/views-purchases.js',
  '/js/views-receiving.js',
  '/js/lookup.js',
  '/js/views-catalog.js',
  '/js/views-affiliate-dashboard.js',
  '/js/views-landing-gallery.js',
  '/js/views-affiliate-library.js',
  '/assets/affiliate-library/tianguis.webp',
  '/assets/affiliate-library/boutique.webp',
  '/assets/affiliate-library/mayoreo.webp',
  '/assets/affiliate-library/zapateria-inventario.webp',
  '/assets/affiliate-library/zapateria-caja.webp',
  '/assets/affiliate-library/zapateria-ventas.webp',
  '/assets/affiliate-library/presentacion.webp',
  '/assets/landing-3/zoco-z.svg',
  '/assets/affiliate-library/folder.svg',
  '/assets/affiliate-library/folders.svg',
  '/assets/affiliate-library/footprints.svg',
  '/assets/affiliate-library/chevron-right.svg',
  '/assets/affiliate-library/chevron-up.svg',
  '/js/views-home.js',
  '/js/views-ai.js',
  '/js/ai-session.js',
  '/js/ai-credential-save.js',
  '/js/config.js',
  '/js/chat-mascots.js',
  '/css/chat-mascots.css',
  '/assets/retro-chat/retro-01.png',
  '/assets/retro-chat/retro-02.png',
  '/assets/retro-chat/retro-03.png',
  '/assets/retro-chat/retro-04.png',
  '/assets/retro-chat/retro-05.png',
  '/assets/retro-chat/retro-06.png',
  '/assets/retro-chat/retro-07.png',
  '/assets/retro-chat/tema-pin.png',
  '/assets/retro-chat/tema-terminal.png',
  '/assets/ai-brands/claude-color.svg',
  '/assets/ai-brands/deepseek-color.svg',
  '/assets/ai-brands/gemini-color.svg',
  '/assets/ai-brands/grok.svg',
  '/assets/ai-brands/groq.svg',
  '/assets/ai-brands/mistral-color.svg',
  '/assets/ai-brands/openai.svg',
  '/assets/ai-brands/openrouter.svg',
  '/assets/ai-brands/perplexity-color.svg',
  '/js/mascot.js',
  '/js/tour.js',
  '/assets/landing-2/mascota-perla.webp',
  '/assets/mascotas/jaguar-saludo.gif',
  '/assets/mascotas/manati-saludo.gif',
  '/assets/mascotas/aguila-saludo.gif',
  '/assets/mascotas/ajolote-saludo.gif',
  '/assets/mascotas/quetzal-saludo.gif',
  '/assets/demo/lavado-de-cabello.webp',
  '/css/app.css?v=86',
  '/js/scanner.js',
  '/js/vendor/zxing-0.23.0.min.js',
  '/js/printer.js',
  '/manifest.webmanifest',
  '/zoco-icon.svg',
  '/zoco-cristal-192.png',
  '/zoco-cristal-512.png',
  '/zoco-cristal-maskable-512.png',
  '/apple-touch-icon.png?v=54',
  '/assets/intro/cristal-poster.webp',
  '/assets/intro/cristal-cover.webp',
  '/zoco-192.png',
  '/zoco-512.png',
  '/apple-touch-icon.png',
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then(async (c) => { await c.addAll(SHELL); try { await c.add(new Request('/assets/intro/cristal.mp4',{signal:AbortSignal.timeout(4000)})); } catch {} }).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.pathname.startsWith('/api/')) return; // API siempre en red

  // Responder los rangos de video desde el archivo completo cacheado cuando exista.
  // La presentación tiene un póster de respaldo si la red o el reproductor fallan.
  if(url.origin===self.location.origin && url.pathname==='/assets/intro/cristal.mp4'){
    e.respondWith((async()=>{
      const cached=await caches.match(url.pathname);
      const range=e.request.headers.get('range');
      if(!cached)return fetch(e.request);
      if(!range)return cached;
      const m=/^bytes=(\d*)-(\d*)$/.exec(range);
      if(!m||(!m[1]&&!m[2]))return fetch(e.request);
      const bytes=await cached.arrayBuffer();
      const total=bytes.byteLength;
      const start=m[1]?Number(m[1]):Math.max(0,total-Number(m[2]));
      const end=m[1]&&m[2]?Math.min(total-1,Number(m[2])):total-1;
      if(!Number.isSafeInteger(start)||!Number.isSafeInteger(end)||start<0||start>=total||end<start)
        return new Response(null,{status:416,headers:{'Content-Range':'bytes */'+total}});
      return new Response(bytes.slice(start,end+1),{status:206,headers:{'Content-Type':'video/mp4','Accept-Ranges':'bytes','Content-Length':String(end-start+1),'Content-Range':'bytes '+start+'-'+end+'/'+total}});
    })());
    return;
  }

  e.respondWith(
    fetch(e.request)
      .then((res) => {
        const copy = res.clone();
        if (res.ok && url.origin === self.location.origin) caches.open(CACHE).then((c) => c.put(e.request, copy)).catch(() => {});
        return res;
      })
      .catch(() => caches.match(e.request).then((cached) => cached || caches.match('/')))
  );
});

/* ---------- Web Push ---------- */
self.addEventListener('push', (event) => {
  let data = {};
  try { data = event.data ? event.data.json() : {}; } catch { data = { body: event.data ? event.data.text() : '' }; }
  event.waitUntil(
    self.registration.showNotification(data.title || 'ZoCo POS', {
      body: data.body || '',
      icon: '/zoco-cristal-192.png',
      badge: '/zoco-192.png',
      tag: data.tag || 'zoco',
      renotify: true,
      vibrate: [120, 60, 120],
      data: { url: data.url || '/' },
    })
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const url = event.notification.data?.url || '/';
  event.waitUntil(
    clients.matchAll({ type: 'window', includeUncontrolled: true }).then((list) => {
      for (const c of list) {
        if (c.url.includes(location.origin) && 'focus' in c) return c.focus();
      }
      return clients.openWindow(url);
    })
  );
});
self.addEventListener('message', (e) => { if (e.data?.type === 'SKIP_WAITING') self.skipWaiting(); });

