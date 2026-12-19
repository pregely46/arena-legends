/* ARENA LEGENDS · service worker de REVERSA. Sólo se publica con scripts/rollback-pages-root.sh.
 * Los celulares que ya instalaron la PWA tienen un service worker que sirve el juego desde su caché; para que vuelvan a ver lo que hay en el servidor
 * hay que reemplazar ese sw.js por éste: al activarse borra las cachés del juego, se da de baja y recarga las pestañas abiertas. No guarda nada. */
'use strict';
self.addEventListener('install', () => { self.skipWaiting(); });
self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    const mine = 'arena:' + new URL(self.registration.scope).pathname + ':';   // sólo las cachés de ESTE ámbito (beta/ tiene las suyas)
    for (const k of await caches.keys()) if (k.startsWith(mine)) await caches.delete(k);
    await self.registration.unregister();
    for (const c of await self.clients.matchAll({ type: 'window' })) c.navigate(c.url).catch(() => undefined);
  })());
});
