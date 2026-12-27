// Empaqueta el juego en un solo archivo HTML que funciona con doble clic (sin servidor).
const esbuild = require('esbuild');
const fs = require('fs');
const path = require('path');

const root = path.resolve(__dirname, '..');
const dev = process.argv.includes('--dev');
const entry = process.argv.find(a => a.startsWith('--entry='))?.slice(8) ?? 'src/main.ts';
// --pwa (v0.9): salida en dist-pwa/ (carpeta publicable): los sprites van como ARCHIVOS (cacheables por archivo), no en base64 dentro del HTML
const pwa = process.argv.includes('--pwa');
// --pilot (piloto de música/animación/sonido): compilación AISLADA (dist-piloto/) que incluye la pista candidata y el selector Original/Piloto. Nunca se usa para dist/, dist-pwa/ ni Pages.
const pilot = process.argv.includes('--pilot');
const crypto = require('crypto');
// --channel=beta: la copia de prueba se instala con otro nombre («ARENA LEGENDS β») para no confundirla con la pública (misma marca, mismo código)
const beta = process.argv.includes('--channel=beta');
const pwaAssets = []; // { url, core }  (sólo --pwa)
const RESIDENT = ['warrior', 'mage']; // = RESIDENT de src/game/spritePacks.ts (se precargan en la instalación de la PWA)
// paquetes de sprites (atlas WebP en base64 + manifiesto) generados por tools/sprites/bake_char.py
function spritePacks() {
  const dir = path.join(root, 'assets/sprites'); const out = {};
  if (!fs.existsSync(dir)) return out;
  for (const id of fs.readdirSync(dir)) {
    const mp = path.join(dir, id, 'manifest.json'); if (!fs.existsSync(mp)) continue;
    const manifest = JSON.parse(fs.readFileSync(mp, 'utf8'));
    const pp = path.join(dir, id, 'portrait.webp');
    const b64 = (f) => {
      if (!pwa) return 'data:image/webp;base64,' + fs.readFileSync(f).toString('base64');
      // PWA: URL relativa con hash de contenido (?v=) para que el service worker sólo vuelva a bajar lo que cambió
      const rel = path.relative(path.join(root, 'assets'), f).split(path.sep).join('/');
      const h = crypto.createHash('sha1').update(fs.readFileSync(f)).digest('hex').slice(0, 8);
      const url = `assets/${rel}?v=${h}`;
      pwaAssets.push({ url, file: f, rel, core: !rel.includes('/layers/') && RESIDENT.includes(id) });
      return url;
    };
    out[id] = { manifest, portrait: fs.existsSync(pp) ? b64(pp) : undefined, atlases: manifest.atlases.map(f => b64(path.join(dir, id, f))) };
    // v0.7: capas de equipamiento (capa, arma, escudo…) horneadas aparte del cuerpo: assets/sprites/<clase>/layers/<capa>/
    const ld = path.join(dir, id, 'layers');
    if (fs.existsSync(ld)) {
      out[id].layers = {};
      for (const lid of fs.readdirSync(ld).sort()) {
        const lm = path.join(ld, lid, 'manifest.json'); if (!fs.existsSync(lm)) continue;
        const lman = JSON.parse(fs.readFileSync(lm, 'utf8')); const lp = path.join(ld, lid, 'portrait.webp');
        out[id].layers[lid] = { manifest: lman, portrait: fs.existsSync(lp) ? b64(lp) : undefined, atlases: lman.atlases.map(f => b64(path.join(ld, lid, f))) };
      }
    }
  }
  return out;
}
// v0.10: renders de presentación (lobby/selección/tienda): assets/heroes/<clase>.webp + heroes.json (≈80 KB en total), embebidos en base64 en ambos builds.
function heroes() {
  const dir = path.join(root, 'assets/heroes'), jf = path.join(dir, 'heroes.json'), out = {};
  if (!fs.existsSync(jf)) return out;
  const meta = JSON.parse(fs.readFileSync(jf, 'utf8'));
  for (const id of Object.keys(meta)) out[id] = { uri: 'data:image/webp;base64,' + fs.readFileSync(path.join(dir, id + '.webp')).toString('base64'), w: meta[id].w, h: meta[id].h, ax: meta[id].ax, ay: meta[id].ay };
  return out;
}
// v0.10 (arte externo, paquetes de ChatGPT preparados por tools/assets/prepare_art.py): fondos, íconos, insignias, retratos, héroes/apariencias e ítems de tienda.
// HTML único: base64 dentro del HTML. PWA: archivos `art/…?v=hash` (el HTML no engorda y el service worker los cachea por archivo).
// Claves: bg:<id>, icons, ranks, portrait:<clase>, hero:<id> (hero_<clase> / look_<id>), item:<id>. Si falta un archivo el juego usa su arte procedural.
const ART_CORE = new Set(['icons', 'ranks', 'bg:bg_lobby', 'bg:bg_hall_dim', 'bg:bg_loading']);
function artPacks() {
  const out = {}, A = (...p) => path.join(root, 'assets', ...p);
  const src = (file) => {
    if (!pwa) return 'data:image/webp;base64,' + fs.readFileSync(file).toString('base64');
    const rel = 'art/' + path.relative(A(), file).split(path.sep).join('/').replace(/^(ui|heroes|shop)\//, (m) => m);
    const h = crypto.createHash('sha1').update(fs.readFileSync(file)).digest('hex').slice(0, 8);
    return { rel, url: `${rel}?v=${h}`, file };
  };
  const add = (key, file, meta = {}, core = false) => {
    if (!fs.existsSync(file)) return;
    const s = src(file);
    if (typeof s === 'string') out[key] = { src: s, ...meta };
    else { out[key] = { src: s.url, ...meta }; pwaAssets.push({ url: s.url, file: s.file, rel: s.rel, core, art: true }); }
  };
  const readJ = (f) => (fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf8')) : null);
  const bgd = A('ui/bg');
  if (fs.existsSync(bgd)) for (const f of fs.readdirSync(bgd).sort()) if (f.endsWith('.webp')) add('bg:' + f.slice(0, -5), path.join(bgd, f), {}, ART_CORE.has('bg:' + f.slice(0, -5)));
  const ij = readJ(A('ui/icons/icons.json')); if (ij) add('icons', A('ui/icons/icons.webp'), ij, true);
  const rj = readJ(A('ui/ranks/ranks.json')); if (rj) add('ranks', A('ui/ranks/ranks.webp'), rj, true);
  const pd = A('ui/portraits');
  if (fs.existsSync(pd)) for (const f of fs.readdirSync(pd).sort()) if (f.endsWith('.webp')) add('portrait:' + f.slice(0, -5), path.join(pd, f), {}, true);
  const hj = readJ(A('heroes/art/art.json'));
  if (hj) for (const [id, m] of Object.entries(hj)) add('hero:' + id, A('heroes/art', id + '.webp'), m, id.startsWith('hero_'));
  const sj = readJ(A('shop/shop.json'));
  if (sj) for (const [id, m] of Object.entries(sj)) add('item:' + id, A('shop', id + '.webp'), m, false);
  // combate (v0.10, paquetes 06/07): capas de arena por arena y piezas compartidas, atlas de VFX y marcos del HUD; todo por demanda, nada en el núcleo
  const aj = readJ(A('arenas/arenas.json'));
  if (aj) {
    for (const [a, m] of Object.entries(aj.arenas)) {
      add(`arena:${a}:base`, A('arenas', a, 'base.webp'), { w: 1720, h: 720, floor: m.floor }, false);
      if (m.light) add(`arena:${a}:light`, A('arenas', a, 'light.webp'), m.light, false);
      if (m.decal) add(`arena:${a}:decal`, A('arenas', a, 'decal.webp'), m.decal, false);
      for (const [n, pm] of Object.entries(m.pieces)) add(`arena:${a}:${n}`, A('arenas', a, n + '.webp'), pm, false);
    }
    for (const [n, pm] of Object.entries(aj.shared)) add(`arena:shared:${n}`, A('arenas/shared', n + '.webp'), pm, false);
  }
  const dj = readJ(A('dummy/dummy.json')); if (dj) add('dummy', A('dummy/dummy.webp'), dj, false);
  const fj = readJ(A('fx/fx.json')); if (fj) add('fx', A('fx/fx.webp'), fj, false);
  const hd = A('ui/combat');
  if (fs.existsSync(hd)) for (const f of fs.readdirSync(hd).sort()) if (f.endsWith('.webp')) add('hud:' + f.slice(0, -5), path.join(hd, f), {}, false);
  return out;
}
// audio (v0.5.2): efectos WAV (Kenney CC0 en assets/audio/sfx + impacto de armadura en assets-src/audio-private) y música MP3 (Pixabay, sólo en audio-private,
// que NO se versiona). Todo viaja DENTRO del HTML en base64; si falta audio-private el juego compila igual y usa la música sintetizada.
function audioPacks() {
  const out = { music: {}, sfx: {} };
  const b64 = (f, mime) => `data:${mime};base64,` + fs.readFileSync(f).toString('base64');
  for (const dir of [path.join(root, 'assets/audio/sfx'), path.join(root, 'assets-src/audio-private')]) {
    if (!fs.existsSync(dir)) continue;
    for (const f of fs.readdirSync(dir).sort()) {
      const full = path.join(dir, f);
      if (f.endsWith('.wav')) out.sfx[f.slice(0, -4)] = b64(full, 'audio/wav');
      else if (f.startsWith('music_') && f.endsWith('.mp3')) out.music[f.slice(6, -4)] = b64(full, 'audio/mpeg');
    }
  }
  return out;
}
const outName = process.argv.find(a => a.startsWith('--out='))?.slice(6) ?? (pilot ? 'dist-piloto/index.html' : pwa ? 'dist-pwa/index.html' : 'dist/index.html');
/** Pista candidata del piloto (copia de bucle en FLAC, sin pérdida); vive en assets-src/audio-private/pilot (no versionado). */
function pilotPack() {
  if (!pilot) return null;
  const f = path.join(root, 'assets-src/audio-private/pilot/coliseo_bucle.flac');
  if (!fs.existsSync(f)) { console.error('ERROR: falta ' + f + ' (python3 -I tools/audio/preparar_pista_piloto.py)'); process.exit(1); }
  return { track: `data:audio/flac;base64,` + fs.readFileSync(f).toString('base64'), mime: 'audio/flac' };
}

/** Configuración pública del modo online (v0.8): sólo valores no secretos. La compilación se detiene si aparece una clave privada. */
function onlineConfig() {
  const file = path.join(__dirname, '..', 'online.config.json');
  const base = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : {};
  const cfg = {
    serverUrl: process.env.ARENA_SERVER_URL ?? base.serverUrl ?? '',
    supabaseUrl: process.env.ARENA_SUPABASE_URL ?? base.supabaseUrl ?? '',
    supabasePublishableKey: process.env.ARENA_SUPABASE_PUBLISHABLE_KEY ?? base.supabasePublishableKey ?? '',
  };
  const vals = Object.values(cfg).join(' ');
  if (/sb_secret_|service_role/i.test(vals) || /eyJ[A-Za-z0-9_-]{10,}\.eyJ[A-Za-z0-9_-]{10,}/.test(vals) && /service_role/.test(Buffer.from((vals.match(/eyJ[A-Za-z0-9_-]{10,}\.(eyJ[A-Za-z0-9_-]{10,})/) || [])[1] || '', 'base64').toString())) {
    console.error('ERROR: la configuración pública contiene una clave privada (secret/service_role). Quitala: esa clave sólo va en el servidor.'); process.exit(1);
  }
  if (cfg.serverUrl && !/^wss?:\/\/[^\s]+$/.test(cfg.serverUrl)) { console.error('ERROR: serverUrl debe empezar con wss:// (o ws:// para pruebas locales)'); process.exit(1); }
  return cfg;
}

/** Identificador visible de la compilación (meta «arena-build» del HTML): versión + commit, para comprobar qué se publicó. */
const BUILD = (() => {
  let h = 'sin-git';
  try { h = require('child_process').execSync('git rev-parse --short HEAD', { cwd: root, stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim(); } catch { /* sin git */ }
  return (pilot ? 'v0.10.1-piloto+' : 'v0.10.1-beta+') + h;
})();

/** Resto de la carpeta publicable de la PWA: sprites como archivos, manifiesto, service worker, íconos y pantallas de inicio. */
function writePwa(dir, splash) {
  const copy = (from, to) => { fs.mkdirSync(path.dirname(to), { recursive: true }); fs.copyFileSync(from, to); };
  for (const a of pwaAssets) copy(a.file, path.join(dir, a.url.split('?')[0]));
  for (const f of fs.readdirSync(path.join(root, 'assets-pwa/icons'))) copy(path.join(root, 'assets-pwa/icons', f), path.join(dir, 'icons', f));
  for (const d of splash) copy(path.join(root, 'assets-pwa/splash', d.file), path.join(dir, 'splash', d.file));
  const manifest = {
    id: './', name: beta ? 'ARENA LEGENDS β (prueba)' : 'ARENA LEGENDS', short_name: beta ? 'Arena β' : 'Arena Legends', description: 'Combate de arena 1 vs 1: seis luchadores, tres arenas, modo online y rankings.',
    start_url: './', scope: './', lang: 'es', dir: 'ltr', categories: ['games'],
    display: 'fullscreen', display_override: ['fullscreen', 'standalone', 'minimal-ui'], orientation: 'landscape',
    background_color: '#0b0806', theme_color: '#0b0806',
    icons: [
      { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
      { src: 'icons/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
  };
  fs.writeFileSync(path.join(dir, 'manifest.webmanifest'), JSON.stringify(manifest, null, 2) + '\n');
  const shell = ['index.html', 'manifest.webmanifest', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/icon-maskable-512.png', 'icons/apple-touch-icon-180.png', 'icons/favicon-32.png', 'icons/favicon-48.png'];
  const sw = fs.readFileSync(path.join(__dirname, 'pwa/sw.template.js'), 'utf8')
    .replace('__BUILD__', BUILD).replace('__SHELL__', JSON.stringify(shell))
    .replace('__CORE__', JSON.stringify(pwaAssets.filter(a => a.core).map(a => a.url)))
    .replace('__LATER__', JSON.stringify(pwaAssets.filter(a => !a.core).map(a => a.url)));
  fs.writeFileSync(path.join(dir, 'sw.js'), sw);
  const total = pwaAssets.reduce((n, a) => n + fs.statSync(a.file).size, 0);
  console.log(`${path.relative(root, dir)}: ${pwaAssets.length} sprites (${(total / 1048576).toFixed(1)} MB) + manifiesto + sw.js + ${shell.length - 2} íconos + ${splash.length} pantallas de inicio`);
}
const SPRITES = spritePacks();
const ART = artPacks();
esbuild.build({
  entryPoints: [path.resolve(root, entry)],
  bundle: true,
  write: false,
  format: 'iife',
  target: 'es2020',
  minify: !dev,
  sourcemap: false,
  legalComments: 'none',
  alias: { phaser: path.join(root, 'node_modules/phaser/dist/phaser.min.js') },
  define: { 'process.env.NODE_ENV': dev ? '"development"' : '"production"', __SPRITE_PACKS__: JSON.stringify(SPRITES), __PWA__: pwa ? 'true' : 'false', __PILOT__: pilot ? 'true' : 'false', __PILOT_PACK__: JSON.stringify(pilotPack()), __AUDIO_PACKS__: JSON.stringify(audioPacks()), __HEROES__: JSON.stringify(heroes()), __ART__: JSON.stringify(ART), __ONLINE_CONFIG__: JSON.stringify(onlineConfig()) },
  logLevel: 'warning',
}).then(res => {
  const js = res.outputFiles[0].text.replace(/<\/script/gi, '<\\/script');
  // Avisos de licencia de lo que se distribuye dentro del HTML (Phaser y su dependencia eventemitter3, ambas MIT)
  const lic = (f) => fs.readFileSync(path.join(root, 'node_modules', f), 'utf8').replace(/--/g, '- -').trim();
  const notices = `ARENA LEGENDS v0.5.2 - avisos de licencias de terceros incluidos en este archivo\n\n=== Phaser 3.90.0 (https://phaser.io) ===\n${lic('phaser/LICENSE.md')}\n\n=== eventemitter3 5.0.4 (dependencia de Phaser) ===\n${lic('eventemitter3/LICENSE')}\n\nSprites de los seis luchadores (Guerrero, Mago, Asesino, Arquero, Barbaro y Picaro): generados por este proyecto a partir de modelos 3D y animaciones de Kay Lousberg (KayKit Adventurers 2.0 FREE y KayKit Character Animations 1.1; incluye Rogue, Rogue_Hooded, Ranger y Barbarian), licencia CC0 1.0 (dominio publico; https://kaylousberg.com). No se incluyen modelos 3D en este archivo, solo los sprites renderizados. El resto del arte se genera por codigo.\n\n=== Audio (v0.5.2) ===\nEfectos: Kenney 'Impact Sounds' y 'RPG Audio' (www.kenney.nl), CC0 1.0. Musica de menu: 'Fantasy Medieval Epic Music' por deuslower (Pixabay). Musica de combate: 'Medieval Adventure Cinematic Epic Trailer' por VasilyatSevich (Pixabay). Impacto de armadura: 'Armor Impact From Sword' por Dragon Studio (Pixabay). Los archivos de Pixabay se usan bajo la Pixabay Content License, recortados y recomprimidos, solo como parte de este juego. El resto del sonido es sintetizado.`;
  fs.writeFileSync(path.join(root, 'THIRD_PARTY_LICENSES.txt'), notices.replace(/- -/g, '--') + '\n');
  // --- cabecera extra de la PWA: manifiesto, íconos, pantallas de inicio de iOS, área segura (muesca) y barra de estado translúcida
  const splash = pwa ? JSON.parse(fs.readFileSync(path.join(root, 'assets-pwa/splash.json'), 'utf8')) : [];
  const pwaHead = pwa ? `
<link rel="manifest" href="manifest.webmanifest">
<link rel="icon" type="image/png" sizes="32x32" href="icons/favicon-32.png">
<link rel="icon" type="image/png" sizes="48x48" href="icons/favicon-48.png">
<link rel="apple-touch-icon" href="icons/apple-touch-icon-180.png">
<meta name="apple-mobile-web-app-status-bar-style" content="black-translucent">
<meta name="application-name" content="${beta ? 'Arena β' : 'Arena Legends'}">
<meta name="color-scheme" content="dark">
${splash.map(d => `<link rel="apple-touch-startup-image" media="(device-width: ${d.w}px) and (device-height: ${d.h}px) and (-webkit-device-pixel-ratio: ${d.dpr}) and (orientation: ${d.orientation})" href="splash/${d.file}">`).join('\n')}` : '';
  const viewport = pwa ? 'width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no,viewport-fit=cover' : 'width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no';
  // PWA: el contenedor del juego respeta el área segura (muesca/isla/barra de gestos) sin padding, para no alterar el cálculo de Phaser
  const gameCss = pwa ? '#game{position:fixed;left:env(safe-area-inset-left,0px);right:env(safe-area-inset-right,0px);top:env(safe-area-inset-top,0px);bottom:env(safe-area-inset-bottom,0px);display:flex;align-items:center;justify-content:center}'
    : '#game{width:100vw;height:100vh;height:100dvh;display:flex;align-items:center;justify-content:center}';
  const html = `<!DOCTYPE html>
<!--
${notices}
-->

<html lang="es">
<head>
<meta charset="utf-8">
<meta name="viewport" content="${viewport}">
<meta name="apple-mobile-web-app-capable" content="yes">
<meta name="mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-title" content="${beta ? 'Arena β' : 'Arena Legends'}">
<meta name="theme-color" content="#0b0806">
<meta name="arena-build" content="${BUILD}">${pwaHead}
<title>ARENA LEGENDS v0.6</title>
<style>
html,body{margin:0;height:100%;background:#0b0806;overflow:hidden;overscroll-behavior:none;-webkit-touch-callout:none;-webkit-user-select:none;user-select:none;-webkit-tap-highlight-color:transparent}
${gameCss}
canvas{display:block;image-rendering:auto;touch-action:none}
#boot{position:fixed;inset:0;display:flex;align-items:center;justify-content:center;color:#d9b45a;font:600 22px Georgia,serif;letter-spacing:4px;pointer-events:none}
</style>
</head>
<body>
<div id="boot"></div>
<noscript><p style="color:#d9b45a;font:16px Georgia,serif;text-align:center;padding:24px">This game needs JavaScript · Este juego necesita JavaScript · Safari / Chrome</p></noscript>
<div id="game"></div>
<script>
(function(){
var T={es:['CARGANDO…','No se pudo iniciar: ','Sigue cargando… Si no avanza, cierra otras pestañas y recarga la página.','Este juego necesita JavaScript.'],
en:['LOADING…','Could not start: ','Still loading… If it does not move, close other tabs and reload the page.','This game needs JavaScript.'],
pt:['CARREGANDO…','Não foi possível iniciar: ','Ainda carregando… Se não avançar, feche outras abas e recarregue a página.','Este jogo precisa de JavaScript.'],
fr:['CHARGEMENT…','Démarrage impossible : ','Chargement en cours… Si rien ne bouge, ferme les autres onglets et recharge la page.','Ce jeu nécessite JavaScript.'],
it:['CARICAMENTO…','Impossibile avviare: ','Caricamento in corso… Se non avanza, chiudi le altre schede e ricarica la pagina.','Questo gioco richiede JavaScript.'],
de:['LÄDT…','Start nicht möglich: ','Lädt noch… Wenn nichts passiert, schließe andere Tabs und lade die Seite neu.','Dieses Spiel benötigt JavaScript.']};
var lang='en';try{var sv=JSON.parse(localStorage.getItem('arenaLegends.settings.v1')||'{}');var c=[sv&&sv.lang].concat(navigator.languages||[navigator.language||'']);
for(var i=0;i<c.length;i++){var b=String(c[i]||'').toLowerCase().split(/[-_]/)[0];if(T[b]){lang=b;break;}}}catch(e){}
var L=T[lang];document.documentElement.lang=lang==='pt'?'pt-BR':lang;
var boot=document.getElementById('boot');if(boot)boot.textContent=L[0];
var msg=function(t){var b=document.getElementById('boot');if(b){b.style.cssText+=';font-size:14px;padding:24px;text-align:center;letter-spacing:1px;flex-direction:column';b.textContent=t;}};
window.addEventListener('error',function(e){msg(L[1]+(e&&e.message||'error'));});
window.addEventListener('unhandledrejection',function(e){msg(L[1]+(e&&e.reason&&e.reason.message||e.reason||'error'));});
setTimeout(function(){if(document.getElementById('boot'))msg(L[2]);},30000);})();
</script>
<script>${js}</script>
</body>
</html>`;
  const out = path.resolve(root, outName);
  fs.mkdirSync(path.dirname(out), { recursive: true });
  fs.writeFileSync(out, html);
  console.log(`${outName}: ${(html.length / 1024).toFixed(0)} KB${dev ? ' (dev)' : ''}`);
  if (pwa) writePwa(path.dirname(out), splash);
}).catch(() => process.exit(1));
