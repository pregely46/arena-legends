/* ARENA LEGENDS · service worker (v0.9). Plantilla: scripts/build.cjs --pwa reemplaza los marcadores __X__.
 * Estrategia:
 *  - Caché de la aplicación (`arena:<ámbito>:app:<build>`): index.html, manifiesto, íconos. Se renueva en cada versión.
 *  - Caché de sprites (`arena:<ámbito>:assets`): cada archivo lleva ?v=<hash> en la URL, así una versión nueva del código NO vuelve a bajar los 17 MB
 *    y sólo se descargan los sprites que realmente cambiaron. Al activarse se borran los que ya no se usan.
 *  - Navegación e imágenes: caché primero (arranque instantáneo y sin conexión). Todo lo que no es del propio sitio
 *    (WebSocket del servidor de partidas, Supabase, etc.) NO pasa por aquí.
 *  - Una versión nueva se instala en segundo plano y queda «en espera»: la página avisa y el jugador elige cuándo aplicarla (SKIP_WAITING). */
'use strict';
const BUILD = '__BUILD__';
// Las cachés llevan el ÁMBITO (scope) en el nombre: la copia de la raíz y la de beta/ viven en el mismo origen y no deben borrarse ni podarse entre sí.
const SCOPE_PATH = new URL(self.registration.scope).pathname;           // p. ej. /arena-legends/ o /arena-legends/beta/
const PREFIX = 'arena:' + SCOPE_PATH + ':';
const APP_CACHE = PREFIX + 'app:' + BUILD;
const ASSET_CACHE = PREFIX + 'assets';
const SHELL = __SHELL__;          // se descarga en la instalación
const CORE = __CORE__;            // sprites de los luchadores residentes (guerrero y mago): también en la instalación
const LATER = __LATER__;          // el resto de los sprites: bajo demanda o con el mensaje WARM (segundo plano)

self.addEventListener('install', (e) => {
  e.waitUntil((async () => {
    const app = await caches.open(APP_CACHE);
    await Promise.all(SHELL.map(async (u) => { const r = await fetch(u, { cache: 'reload' }); if (!r.ok) throw new Error('shell ' + u + ' ' + r.status); await app.put(u, r); }));
    const as = await caches.open(ASSET_CACHE);
    for (const u of CORE) { if (!(await as.match(u))) { const r = await fetch(u); if (r.ok) await as.put(u, r); } }
  })());
});

self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if ((k.startsWith(PREFIX + 'app:') && k !== APP_CACHE) || k === 'arena-assets' || k.startsWith('arena-app-')) await caches.delete(k);   // + nombres de la primera beta (sin ámbito)
    const keep = new Set([...CORE, ...LATER].map((u) => new URL(u, self.registration.scope).href));
    const as = await caches.open(ASSET_CACHE);
    for (const req of await as.keys()) if (!keep.has(req.url)) await as.delete(req);
    await self.clients.claim();
  })());
});

const isIndex = (url) => { const p = url.pathname; const base = new URL(self.registration.scope).pathname; return p === base || p === base + 'index.html'; };

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (req.mode === 'navigate') {
    if (!isIndex(url)) return;                       // p. ej. latencia.html: directo a la red
    e.respondWith((async () => {
      const hit = await caches.match('index.html', { cacheName: APP_CACHE });
      if (hit) return hit;
      try { return await fetch(req); } catch { return new Response('offline', { status: 503, headers: { 'content-type': 'text/plain' } }); }
    })());
    return;
  }
  const rel = url.pathname.slice(new URL(self.registration.scope).pathname.length) + url.search;
  if (rel.startsWith('assets/sprites/') || rel.startsWith('art/')) {
    e.respondWith((async () => {
      const as = await caches.open(ASSET_CACHE);
      const hit = await as.match(req.url); if (hit) return hit;
      const r = await fetch(req); if (r.ok) as.put(req.url, r.clone()); return r;
    })());
    return;
  }
  if (SHELL.includes(rel)) {
    e.respondWith((async () => (await caches.match(rel, { cacheName: APP_CACHE })) || fetch(req))());
  }
});

let warming = false;
self.addEventListener('message', (e) => {
  const d = e.data || {};
  if (d.type === 'SKIP_WAITING') self.skipWaiting();
  else if (d.type === 'GET_VERSION' && e.source) e.source.postMessage({ type: 'VERSION', build: BUILD });
  else if (d.type === 'WARM' && !warming) {
    warming = true;
    e.waitUntil((async () => {
      let fetched = 0, failed = 0;
      try {
        const as = await caches.open(ASSET_CACHE);
        for (const u of LATER) {
          if (await as.match(u)) continue;
          try { const r = await fetch(u); if (r.ok) { await as.put(u, r); fetched++; } else failed++; } catch { failed++; break; }   // sin red: se corta y se reintenta en la próxima apertura
        }
      } finally { warming = false; }
      for (const c of await self.clients.matchAll()) c.postMessage({ type: failed ? 'WARM_PARTIAL' : 'WARM_DONE', fetched, failed });
    })());
  }
});
