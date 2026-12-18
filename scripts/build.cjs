// Empaqueta el juego en un solo archivo HTML que funciona con doble clic (sin servidor).
const esbuild = require('esbuild');
const fs = require('fs');
const path = require('path');

const root = path.resolve(__dirname, '..');
const dev = process.argv.includes('--dev');
const entry = process.argv.find(a => a.startsWith('--entry='))?.slice(8) ?? 'src/main.ts';
// paquetes de sprites (atlas WebP en base64 + manifiesto) generados por tools/sprites/bake_char.py
function spritePacks() {
  const dir = path.join(root, 'assets/sprites'); const out = {};
  if (!fs.existsSync(dir)) return out;
  for (const id of fs.readdirSync(dir)) {
    const mp = path.join(dir, id, 'manifest.json'); if (!fs.existsSync(mp)) continue;
    const manifest = JSON.parse(fs.readFileSync(mp, 'utf8'));
    const pp = path.join(dir, id, 'portrait.webp');
    const b64 = (f) => 'data:image/webp;base64,' + fs.readFileSync(f).toString('base64');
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
const outName = process.argv.find(a => a.startsWith('--out='))?.slice(6) ?? 'dist/index.html';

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
  return 'v0.8.7+' + h;
})();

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
  define: { 'process.env.NODE_ENV': dev ? '"development"' : '"production"', __SPRITE_PACKS__: JSON.stringify(spritePacks()), __AUDIO_PACKS__: JSON.stringify(audioPacks()), __ONLINE_CONFIG__: JSON.stringify(onlineConfig()) },
  logLevel: 'warning',
}).then(res => {
  const js = res.outputFiles[0].text.replace(/<\/script/gi, '<\\/script');
  // Avisos de licencia de lo que se distribuye dentro del HTML (Phaser y su dependencia eventemitter3, ambas MIT)
  const lic = (f) => fs.readFileSync(path.join(root, 'node_modules', f), 'utf8').replace(/--/g, '- -').trim();
  const notices = `ARENA LEGENDS v0.5.2 - avisos de licencias de terceros incluidos en este archivo\n\n=== Phaser 3.90.0 (https://phaser.io) ===\n${lic('phaser/LICENSE.md')}\n\n=== eventemitter3 5.0.4 (dependencia de Phaser) ===\n${lic('eventemitter3/LICENSE')}\n\nSprites de los seis luchadores (Guerrero, Mago, Asesino, Arquero, Barbaro y Picaro): generados por este proyecto a partir de modelos 3D y animaciones de Kay Lousberg (KayKit Adventurers 2.0 FREE y KayKit Character Animations 1.1; incluye Rogue, Rogue_Hooded, Ranger y Barbarian), licencia CC0 1.0 (dominio publico; https://kaylousberg.com). No se incluyen modelos 3D en este archivo, solo los sprites renderizados. El resto del arte se genera por codigo.\n\n=== Audio (v0.5.2) ===\nEfectos: Kenney 'Impact Sounds' y 'RPG Audio' (www.kenney.nl), CC0 1.0. Musica de menu: 'Fantasy Medieval Epic Music' por deuslower (Pixabay). Musica de combate: 'Medieval Adventure Cinematic Epic Trailer' por VasilyatSevich (Pixabay). Impacto de armadura: 'Armor Impact From Sword' por Dragon Studio (Pixabay). Los archivos de Pixabay se usan bajo la Pixabay Content License, recortados y recomprimidos, solo como parte de este juego. El resto del sonido es sintetizado.`;
  fs.writeFileSync(path.join(root, 'THIRD_PARTY_LICENSES.txt'), notices.replace(/- -/g, '--') + '\n');
  const html = `<!DOCTYPE html>
<!--
${notices}
-->

<html lang="es">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no">
<meta name="apple-mobile-web-app-capable" content="yes">
<meta name="mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-title" content="Arena Legends">
<meta name="theme-color" content="#0b0806">
<meta name="arena-build" content="${BUILD}">
<title>ARENA LEGENDS v0.6</title>
<style>
html,body{margin:0;height:100%;background:#0b0806;overflow:hidden;overscroll-behavior:none;-webkit-touch-callout:none;-webkit-user-select:none;user-select:none;-webkit-tap-highlight-color:transparent}
#game{width:100vw;height:100vh;height:100dvh;display:flex;align-items:center;justify-content:center}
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
}).catch(() => process.exit(1));
