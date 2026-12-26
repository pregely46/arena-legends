/* ARENA LEGENDS · service worker (v0.9). Plantilla: scripts/build.cjs --pwa reemplaza los marcadores __X__.
 * Estrategia:
 *  - Caché de la aplicación (`arena:<ámbito>:app:<build>`): index.html, manifiesto, íconos. Se renueva en cada versión.
 *  - Caché de sprites (`arena:<ámbito>:assets`): cada archivo lleva ?v=<hash> en la URL, así una versión nueva del código NO vuelve a bajar los 17 MB
 *    y sólo se descargan los sprites que realmente cambiaron. Al activarse se borran los que ya no se usan.
 *  - Navegación e imágenes: caché primero (arranque instantáneo y sin conexión). Todo lo que no es del propio sitio
 *    (WebSocket del servidor de partidas, Supabase, etc.) NO pasa por aquí.
 *  - Una versión nueva se instala en segundo plano y queda «en espera»: la página avisa y el jugador elige cuándo aplicarla (SKIP_WAITING). */
'use strict';
const BUILD = 'v0.10.0-beta+71b3a23';
// Las cachés llevan el ÁMBITO (scope) en el nombre: la copia de la raíz y la de beta/ viven en el mismo origen y no deben borrarse ni podarse entre sí.
const SCOPE_PATH = new URL(self.registration.scope).pathname;           // p. ej. /arena-legends/ o /arena-legends/beta/
const PREFIX = 'arena:' + SCOPE_PATH + ':';
const APP_CACHE = PREFIX + 'app:' + BUILD;
const ASSET_CACHE = PREFIX + 'assets';
const SHELL = ["index.html","manifest.webmanifest","icons/icon-192.png","icons/icon-512.png","icons/icon-maskable-512.png","icons/apple-touch-icon-180.png","icons/favicon-32.png","icons/favicon-48.png"];          // se descarga en la instalación
const CORE = ["assets/sprites/mage/portrait.webp?v=62c23e4e","assets/sprites/mage/atlas_0.webp?v=17fd2b11","assets/sprites/mage/atlas_1.webp?v=286b6e5e","assets/sprites/warrior/portrait.webp?v=888e779d","assets/sprites/warrior/atlas_0.webp?v=960f2976","assets/sprites/warrior/atlas_1.webp?v=57a5cdb8"];            // sprites de los luchadores residentes (guerrero y mago): también en la instalación
const LATER = ["assets/sprites/archer/portrait.webp?v=be8d2872","assets/sprites/archer/atlas_0.webp?v=00bf4095","assets/sprites/archer/layers/back.quiver/portrait.webp?v=2b74a129","assets/sprites/archer/layers/back.quiver/atlas_0.webp?v=392478da","assets/sprites/archer/layers/cape.azure/portrait.webp?v=811d7e60","assets/sprites/archer/layers/cape.azure/atlas_0.webp?v=b83d45b2","assets/sprites/archer/layers/main.bow/portrait.webp?v=dec8268f","assets/sprites/archer/layers/main.bow/atlas_0.webp?v=ea2a4f64","assets/sprites/archer/layers/main.xbow/portrait.webp?v=dbb89943","assets/sprites/archer/layers/main.xbow/atlas_0.webp?v=700285d0","assets/sprites/assassin/portrait.webp?v=4a9a8814","assets/sprites/assassin/atlas_0.webp?v=07788d96","assets/sprites/assassin/layers/cape.dusk/portrait.webp?v=6306b7cd","assets/sprites/assassin/layers/cape.dusk/atlas_0.webp?v=a14ba0d1","assets/sprites/assassin/layers/main.dagger/atlas_0.webp?v=66a7944e","assets/sprites/assassin/layers/main.sword/atlas_0.webp?v=47d879ad","assets/sprites/assassin/layers/off.dagger/portrait.webp?v=ad9361a0","assets/sprites/assassin/layers/off.dagger/atlas_0.webp?v=20636d36","assets/sprites/barbarian/portrait.webp?v=81b919bb","assets/sprites/barbarian/atlas_0.webp?v=1b3afd61","assets/sprites/barbarian/layers/cape.warlord/portrait.webp?v=81650476","assets/sprites/barbarian/layers/cape.warlord/atlas_0.webp?v=cc1903f0","assets/sprites/barbarian/layers/main.axe2/portrait.webp?v=26c49814","assets/sprites/barbarian/layers/main.axe2/atlas_0.webp?v=4e60d647","assets/sprites/barbarian/layers/main.sword2/portrait.webp?v=5e856221","assets/sprites/barbarian/layers/main.sword2/atlas_0.webp?v=59b06e18","assets/sprites/mage/layers/cape.violet/portrait.webp?v=e5fd9158","assets/sprites/mage/layers/cape.violet/atlas_0.webp?v=cf7b0d5d","assets/sprites/mage/layers/main.staff/portrait.webp?v=40ae72dc","assets/sprites/mage/layers/main.staff/atlas_0.webp?v=ca8f5409","assets/sprites/mage/layers/main.wand/atlas_0.webp?v=24b4c671","assets/sprites/mage/layers/off.book/portrait.webp?v=6ea1e200","assets/sprites/mage/layers/off.book/atlas_0.webp?v=28739490","assets/sprites/mage/layers/off.book_open/portrait.webp?v=64e5edd7","assets/sprites/mage/layers/off.book_open/atlas_0.webp?v=01954efe","assets/sprites/rogue/portrait.webp?v=400adc92","assets/sprites/rogue/atlas_0.webp?v=194e43ab","assets/sprites/rogue/layers/cape.moss/portrait.webp?v=85f973c7","assets/sprites/rogue/layers/cape.moss/atlas_0.webp?v=aec286e8","assets/sprites/rogue/layers/main.dagger/atlas_0.webp?v=e4038dfb","assets/sprites/rogue/layers/main.sword/atlas_0.webp?v=15650bc4","assets/sprites/rogue/layers/off.bomb/portrait.webp?v=047bda6f","assets/sprites/rogue/layers/off.bomb/atlas_0.webp?v=c6da9ed0","assets/sprites/warrior/layers/cape.red/portrait.webp?v=c07f3b56","assets/sprites/warrior/layers/cape.red/atlas_0.webp?v=40e6ce16","assets/sprites/warrior/layers/main.axe/portrait.webp?v=8cd92f5e","assets/sprites/warrior/layers/main.axe/atlas_0.webp?v=ffcd3778","assets/sprites/warrior/layers/main.sword/atlas_0.webp?v=68bdb6ce","assets/sprites/warrior/layers/off.badge/portrait.webp?v=4a9830f6","assets/sprites/warrior/layers/off.badge/atlas_0.webp?v=2dfa77d7","assets/sprites/warrior/layers/off.round/portrait.webp?v=6ebc120b","assets/sprites/warrior/layers/off.round/atlas_0.webp?v=958052d1"];          // el resto de los sprites: bajo demanda o con el mensaje WARM (segundo plano)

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
  if (rel.startsWith('assets/sprites/')) {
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
