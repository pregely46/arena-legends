/* ARENA LEGENDS · service worker (v0.9). Plantilla: scripts/build.cjs --pwa reemplaza los marcadores __X__.
 * Estrategia:
 *  - Caché de la aplicación (`arena:<ámbito>:app:<build>`): index.html, manifiesto, íconos. Se renueva en cada versión.
 *  - Caché de sprites (`arena:<ámbito>:assets`): cada archivo lleva ?v=<hash> en la URL, así una versión nueva del código NO vuelve a bajar los 17 MB
 *    y sólo se descargan los sprites que realmente cambiaron. Al activarse se borran los que ya no se usan.
 *  - Navegación e imágenes: caché primero (arranque instantáneo y sin conexión). Todo lo que no es del propio sitio
 *    (WebSocket del servidor de partidas, Supabase, etc.) NO pasa por aquí.
 *  - Una versión nueva se instala en segundo plano y queda «en espera»: la página avisa y el jugador elige cuándo aplicarla (SKIP_WAITING). */
'use strict';
const BUILD = 'v0.10.0-beta+937c266';
// Las cachés llevan el ÁMBITO (scope) en el nombre: la copia de la raíz y la de beta/ viven en el mismo origen y no deben borrarse ni podarse entre sí.
const SCOPE_PATH = new URL(self.registration.scope).pathname;           // p. ej. /arena-legends/ o /arena-legends/beta/
const PREFIX = 'arena:' + SCOPE_PATH + ':';
const APP_CACHE = PREFIX + 'app:' + BUILD;
const ASSET_CACHE = PREFIX + 'assets';
const SHELL = ["index.html","manifest.webmanifest","icons/icon-192.png","icons/icon-512.png","icons/icon-maskable-512.png","icons/apple-touch-icon-180.png","icons/favicon-32.png","icons/favicon-48.png"];          // se descarga en la instalación
const CORE = ["assets/sprites/mage/portrait.webp?v=62c23e4e","assets/sprites/mage/atlas_0.webp?v=ab230b65","assets/sprites/mage/atlas_1.webp?v=cb95a1dd","assets/sprites/warrior/portrait.webp?v=888e779d","assets/sprites/warrior/atlas_0.webp?v=3fc8c6e3","assets/sprites/warrior/atlas_1.webp?v=437d40de","art/ui/bg/bg_hall_dim.webp?v=f9687029","art/ui/bg/bg_loading.webp?v=57d51115","art/ui/bg/bg_lobby.webp?v=4e10df39","art/ui/icons/icons.webp?v=9b16fb3b","art/ui/ranks/ranks.webp?v=0250cf22","art/ui/portraits/archer.webp?v=4b59000b","art/ui/portraits/assassin.webp?v=6b7b38c9","art/ui/portraits/barbarian.webp?v=0478981c","art/ui/portraits/dummy.webp?v=6a030646","art/ui/portraits/mage.webp?v=369657b0","art/ui/portraits/rogue.webp?v=37ad3ffa","art/ui/portraits/warrior.webp?v=73f8a344","art/heroes/art/hero_archer.webp?v=e2e18447","art/heroes/art/hero_assassin.webp?v=98b8ddca","art/heroes/art/hero_barbarian.webp?v=8066c567","art/heroes/art/hero_mage.webp?v=a1bc6703","art/heroes/art/hero_rogue.webp?v=5ffcc8f2","art/heroes/art/hero_warrior.webp?v=ea0922de"];            // sprites de los luchadores residentes (guerrero y mago): también en la instalación
const LATER = ["assets/sprites/archer/portrait.webp?v=be8d2872","assets/sprites/archer/atlas_0.webp?v=07415142","assets/sprites/archer/layers/back.quiver/portrait.webp?v=2b74a129","assets/sprites/archer/layers/back.quiver/atlas_0.webp?v=2d358d64","assets/sprites/archer/layers/cape.azure/portrait.webp?v=811d7e60","assets/sprites/archer/layers/cape.azure/atlas_0.webp?v=ea1896fb","assets/sprites/archer/layers/main.bow/portrait.webp?v=dec8268f","assets/sprites/archer/layers/main.bow/atlas_0.webp?v=311505c3","assets/sprites/archer/layers/main.xbow/portrait.webp?v=dbb89943","assets/sprites/archer/layers/main.xbow/atlas_0.webp?v=98419adf","assets/sprites/assassin/portrait.webp?v=4a9a8814","assets/sprites/assassin/atlas_0.webp?v=53792aab","assets/sprites/assassin/layers/cape.dusk/portrait.webp?v=6306b7cd","assets/sprites/assassin/layers/cape.dusk/atlas_0.webp?v=b1781893","assets/sprites/assassin/layers/main.dagger/atlas_0.webp?v=96986f3a","assets/sprites/assassin/layers/main.sword/atlas_0.webp?v=361aed98","assets/sprites/assassin/layers/off.dagger/portrait.webp?v=ad9361a0","assets/sprites/assassin/layers/off.dagger/atlas_0.webp?v=5a203488","assets/sprites/barbarian/portrait.webp?v=81b919bb","assets/sprites/barbarian/atlas_0.webp?v=1b3afd61","assets/sprites/barbarian/layers/cape.warlord/portrait.webp?v=81650476","assets/sprites/barbarian/layers/cape.warlord/atlas_0.webp?v=cc1903f0","assets/sprites/barbarian/layers/main.axe2/portrait.webp?v=26c49814","assets/sprites/barbarian/layers/main.axe2/atlas_0.webp?v=4e60d647","assets/sprites/barbarian/layers/main.sword2/portrait.webp?v=5e856221","assets/sprites/barbarian/layers/main.sword2/atlas_0.webp?v=59b06e18","assets/sprites/mage/layers/cape.violet/portrait.webp?v=e5fd9158","assets/sprites/mage/layers/cape.violet/atlas_0.webp?v=c10d242a","assets/sprites/mage/layers/main.staff/portrait.webp?v=40ae72dc","assets/sprites/mage/layers/main.staff/atlas_0.webp?v=6e05cf65","assets/sprites/mage/layers/main.wand/atlas_0.webp?v=88770c55","assets/sprites/mage/layers/off.book/portrait.webp?v=6ea1e200","assets/sprites/mage/layers/off.book/atlas_0.webp?v=d462d602","assets/sprites/mage/layers/off.book_open/portrait.webp?v=64e5edd7","assets/sprites/mage/layers/off.book_open/atlas_0.webp?v=dbfaec3d","assets/sprites/rogue/portrait.webp?v=400adc92","assets/sprites/rogue/atlas_0.webp?v=e369765b","assets/sprites/rogue/layers/cape.moss/portrait.webp?v=85f973c7","assets/sprites/rogue/layers/cape.moss/atlas_0.webp?v=702e1188","assets/sprites/rogue/layers/main.dagger/atlas_0.webp?v=9bee6692","assets/sprites/rogue/layers/main.sword/atlas_0.webp?v=4184cdba","assets/sprites/rogue/layers/off.bomb/portrait.webp?v=047bda6f","assets/sprites/rogue/layers/off.bomb/atlas_0.webp?v=10097274","assets/sprites/warrior/layers/cape.red/portrait.webp?v=c07f3b56","assets/sprites/warrior/layers/cape.red/atlas_0.webp?v=22f7b8a8","assets/sprites/warrior/layers/main.axe/portrait.webp?v=8cd92f5e","assets/sprites/warrior/layers/main.axe/atlas_0.webp?v=3e291fcf","assets/sprites/warrior/layers/main.sword/atlas_0.webp?v=9c0e2743","assets/sprites/warrior/layers/off.badge/portrait.webp?v=4a9830f6","assets/sprites/warrior/layers/off.badge/atlas_0.webp?v=0ca87ba6","assets/sprites/warrior/layers/off.round/portrait.webp?v=6ebc120b","assets/sprites/warrior/layers/off.round/atlas_0.webp?v=87de93c6","art/ui/bg/bg_armory.webp?v=67518a5e","art/ui/bg/bg_missions.webp?v=d69c0218","art/ui/bg/bg_online.webp?v=3bdee858","art/ui/bg/bg_ranking.webp?v=c7a57819","art/ui/bg/bg_results_lose.webp?v=8133921c","art/ui/bg/bg_results_win.webp?v=f310cc8e","art/ui/bg/bg_roster.webp?v=457adc6a","art/ui/bg/bg_versus.webp?v=5016eb08","art/heroes/art/look_archer_champion.webp?v=c5de6749","art/heroes/art/look_archer_imperial.webp?v=3ac0be5e","art/heroes/art/look_archer_ranger.webp?v=1334aadc","art/heroes/art/look_archer_winter.webp?v=bfd27340","art/heroes/art/look_assassin_champion.webp?v=4b5c415e","art/heroes/art/look_assassin_crimson.webp?v=c86e20ab","art/heroes/art/look_assassin_night.webp?v=33f1c9af","art/heroes/art/look_assassin_spectral.webp?v=ce4fb2d4","art/heroes/art/look_barbarian_champion.webp?v=e6f5e477","art/heroes/art/look_barbarian_iron.webp?v=2f81901d","art/heroes/art/look_barbarian_north.webp?v=5da8ffdd","art/heroes/art/look_barbarian_warlord.webp?v=0c39a37c","art/heroes/art/look_mage_archmage.webp?v=f4b0cf0b","art/heroes/art/look_mage_champion.webp?v=e060b086","art/heroes/art/look_mage_glacial.webp?v=1abfd3b5","art/heroes/art/look_mage_pyro.webp?v=26391388","art/heroes/art/look_rogue_champion.webp?v=8e14970f","art/heroes/art/look_rogue_desert.webp?v=cf513d60","art/heroes/art/look_rogue_trickster.webp?v=95af689f","art/heroes/art/look_rogue_venom.webp?v=98bbca99","art/heroes/art/look_warrior_champion.webp?v=2044d3a3","art/heroes/art/look_warrior_dark.webp?v=5166281c","art/heroes/art/look_warrior_golden.webp?v=cb76f8bc","art/heroes/art/look_warrior_royal.webp?v=edc88000","art/shop/cs_av_bolt.webp?v=ac363535","art/shop/cs_av_gem.webp?v=6ce5e133","art/shop/cs_av_tower.webp?v=fc8cbfc3","art/shop/cs_av_trophy.webp?v=f3947512","art/shop/cs_fr_emerald.webp?v=6f0cdd6b","art/shop/cs_fr_obsidian.webp?v=2ac7027d","art/shop/cs_fr_rose.webp?v=4e8f8831","art/shop/cs_fr_sun.webp?v=ab2b29a6","art/shop/cs_fx_confetti.webp?v=1996e5f7","art/shop/cs_fx_fireworks.webp?v=a6e39f12","art/shop/cs_fx_gold.webp?v=26899c14","art/shop/cs_rg_frost.webp?v=80b0b1d5","art/shop/cs_rg_sun.webp?v=c938b9c1","art/shop/cs_rg_thorns.webp?v=9bb590b7","art/shop/eq_archer_cape_black.webp?v=8f98086f","art/shop/eq_archer_cape_green.webp?v=1dab708f","art/shop/eq_archer_quiver_dark.webp?v=b3bf76f0","art/shop/eq_assassin_cape_black.webp?v=aba0b062","art/shop/eq_assassin_cape_crimson.webp?v=cfd7dbc3","art/shop/eq_assassin_cape_white.webp?v=e5e924f1","art/shop/eq_barbarian_cape_black.webp?v=f61cbc3b","art/shop/eq_barbarian_cape_gold.webp?v=6482c4ff","art/shop/eq_barbarian_cape_red.webp?v=be39602a","art/shop/eq_mage_book_open.webp?v=04023371","art/shop/eq_mage_cape_ice.webp?v=4743c19f","art/shop/eq_mage_cape_white.webp?v=7cc85f62","art/shop/eq_rogue_cape_black.webp?v=205b2050","art/shop/eq_rogue_cape_sand.webp?v=98094aee","art/shop/eq_rogue_cape_violet.webp?v=2468b80e","art/shop/eq_warrior_cape_black.webp?v=51f4eb2f","art/shop/eq_warrior_cape_gold.webp?v=6ff9e752","art/shop/eq_warrior_cape_violet.webp?v=79fef8a7","art/shop/eq_warrior_round.webp?v=4f6842f6","art/shop/wp_archer_gold.webp?v=97d7f1f4","art/shop/wp_archer_ice.webp?v=a30db821","art/shop/wp_archer_mastery.webp?v=c30c2622","art/shop/wp_archer_xbow.webp?v=3d6034b0","art/shop/wp_assassin_gold.webp?v=a4bea967","art/shop/wp_assassin_ice.webp?v=4575674d","art/shop/wp_assassin_mastery.webp?v=275cdbf6","art/shop/wp_assassin_sword.webp?v=00d187f6","art/shop/wp_barbarian_axe_dark.webp?v=4c97b927","art/shop/wp_barbarian_axe_gold.webp?v=4368a0aa","art/shop/wp_barbarian_greatsword.webp?v=d9b685cf","art/shop/wp_barbarian_mastery.webp?v=c31b0d6c","art/shop/wp_mage_ember.webp?v=359e26fb","art/shop/wp_mage_ice.webp?v=bc3bd328","art/shop/wp_mage_mastery.webp?v=0fcae762","art/shop/wp_mage_wand.webp?v=5fab513d","art/shop/wp_rogue_gold.webp?v=948b5536","art/shop/wp_rogue_jade.webp?v=a3058fb3","art/shop/wp_rogue_mastery.webp?v=aacb4ad5","art/shop/wp_rogue_sword.webp?v=5695c5cd","art/shop/wp_warrior_axe.webp?v=6ac35bad","art/shop/wp_warrior_gold.webp?v=db25c76a","art/shop/wp_warrior_mastery.webp?v=50d021f0","art/shop/wp_warrior_night.webp?v=74582749","art/arenas/coliseum/base.webp?v=5fc6558b","art/arenas/coliseum/light.webp?v=1543c9ab","art/arenas/coliseum/decal.webp?v=0f782ca5","art/arenas/coliseum/column.webp?v=932ed65a","art/arenas/ruins/base.webp?v=ba2df773","art/arenas/ruins/light.webp?v=06fd86d9","art/arenas/ruins/decal.webp?v=0b1bf3c1","art/arenas/ruins/wall_l.webp?v=ce0cb5a9","art/arenas/ruins/wall_m.webp?v=49e66001","art/arenas/ruins/wall_s.webp?v=951586d1","art/arenas/ruins/pillar.webp?v=2acd7d7f","art/arenas/sanctuary/base.webp?v=f6560702","art/arenas/sanctuary/light.webp?v=e0b39254","art/arenas/sanctuary/decal.webp?v=bebc7ccd","art/arenas/sanctuary/crystal.webp?v=8a4fbe1b","art/arenas/sanctuary/spike_a.webp?v=dc1ae6b6","art/arenas/sanctuary/spike_b.webp?v=65b0ceca","art/arenas/shared/torch.webp?v=fc0d92be","art/arenas/shared/brazier.webp?v=9710a67d","art/arenas/shared/banner_red.webp?v=7349accd","art/arenas/shared/banner_blue.webp?v=c0814573","art/dummy/dummy.webp?v=e1c865fc","art/fx/fx.webp?v=3077a622","art/ui/combat/hud_ability_frame.webp?v=f70593f0","art/ui/combat/hud_health_frame_gold.webp?v=9b07dcdb","art/ui/combat/hud_health_frame_silver.webp?v=1489f4ac","art/ui/combat/hud_panel.webp?v=ce7d5be5"];          // el resto de los sprites: bajo demanda o con el mensaje WARM (segundo plano)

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
