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
    out[id] = { manifest, portrait: fs.existsSync(pp) ? 'data:image/webp;base64,' + fs.readFileSync(pp).toString('base64') : undefined, atlases: manifest.atlases.map(f => 'data:image/webp;base64,' + fs.readFileSync(path.join(dir, id, f)).toString('base64')) };
  }
  return out;
}
const outName = process.argv.find(a => a.startsWith('--out='))?.slice(6) ?? 'dist/index.html';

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
  define: { 'process.env.NODE_ENV': dev ? '"development"' : '"production"', __SPRITE_PACKS__: JSON.stringify(spritePacks()) },
  logLevel: 'warning',
}).then(res => {
  const js = res.outputFiles[0].text.replace(/<\/script/gi, '<\\/script');
  // Avisos de licencia de lo que se distribuye dentro del HTML (Phaser y su dependencia eventemitter3, ambas MIT)
  const lic = (f) => fs.readFileSync(path.join(root, 'node_modules', f), 'utf8').replace(/--/g, '- -').trim();
  const notices = `ARENA LEGENDS v0.5 - avisos de licencias de terceros incluidos en este archivo\n\n=== Phaser 3.90.0 (https://phaser.io) ===\n${lic('phaser/LICENSE.md')}\n\n=== eventemitter3 5.0.4 (dependencia de Phaser) ===\n${lic('eventemitter3/LICENSE')}\n\nSprites de los seis luchadores (Guerrero, Mago, Asesino, Arquero, Barbaro y Picaro): generados por este proyecto a partir de modelos 3D y animaciones de Kay Lousberg (KayKit Adventurers 2.0 FREE y KayKit Character Animations 1.1; incluye Rogue, Rogue_Hooded, Ranger y Barbarian), licencia CC0 1.0 (dominio publico; https://kaylousberg.com). No se incluyen modelos 3D en este archivo, solo los sprites renderizados. El resto del arte y el audio se generan por codigo.`;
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
<title>ARENA LEGENDS v0.5</title>
<style>
html,body{margin:0;height:100%;background:#0b0806;overflow:hidden;overscroll-behavior:none;-webkit-touch-callout:none;-webkit-user-select:none;user-select:none;-webkit-tap-highlight-color:transparent}
#game{width:100vw;height:100vh;height:100dvh;display:flex;align-items:center;justify-content:center}
canvas{display:block;image-rendering:auto;touch-action:none}
#boot{position:fixed;inset:0;display:flex;align-items:center;justify-content:center;color:#d9b45a;font:600 22px Georgia,serif;letter-spacing:4px;pointer-events:none}
</style>
</head>
<body>
<div id="boot">CARGANDO…</div>
<noscript><p style="color:#d9b45a;font:16px Georgia,serif;text-align:center;padding:24px">Este juego necesita JavaScript. Abrilo desde Safari o Chrome (no desde una vista previa de archivos).</p></noscript>
<div id="game"></div>
<script>
(function(){var msg=function(t){var b=document.getElementById('boot');if(b){b.style.cssText+=';font-size:14px;padding:24px;text-align:center;letter-spacing:1px;flex-direction:column';b.textContent=t;}};
window.addEventListener('error',function(e){msg('No se pudo iniciar: '+(e&&e.message||'error desconocido'));});
window.addEventListener('unhandledrejection',function(e){msg('No se pudo iniciar: '+(e&&e.reason&&e.reason.message||e.reason||'error'));});
setTimeout(function(){if(document.getElementById('boot'))msg('Sigue cargando… Si no avanza, cerrá otras pestañas y recargá la página.');},30000);})();
</script>
<script>${js}</script>
</body>
</html>`;
  const out = path.resolve(root, outName);
  fs.mkdirSync(path.dirname(out), { recursive: true });
  fs.writeFileSync(out, html);
  console.log(`${outName}: ${(html.length / 1024).toFixed(0)} KB${dev ? ' (dev)' : ''}`);
}).catch(() => process.exit(1));
