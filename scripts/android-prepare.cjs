// Prepara la carpeta que Capacitor empaqueta (dist-web/) REUTILIZANDO la compilación de la PWA (v0.9): index.html + sprites como archivos + íconos.
// En la app nativa no hace falta service worker ni las pantallas de inicio de iOS (los archivos ya viajan dentro del APK), así que se omiten.
// Uso: node scripts/android-prepare.cjs   (luego: npx cap sync android)
const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '..');
execFileSync(process.execPath, [path.join(__dirname, 'build.cjs'), '--pwa'], { cwd: root, stdio: 'inherit' });
const src = path.join(root, 'dist-pwa'), dst = path.join(root, 'dist-web');
fs.rmSync(dst, { recursive: true, force: true });
fs.cpSync(src, dst, { recursive: true, filter: (f) => { const rel = path.relative(src, f); return rel !== 'sw.js' && rel !== 'splash' && !rel.startsWith('splash' + path.sep); } });
// el HTML anuncia las pantallas de inicio de iOS: en nativo no existen, se quitan las referencias para no pedir archivos inexistentes
const ix = path.join(dst, 'index.html');
fs.writeFileSync(ix, fs.readFileSync(ix, 'utf8').replace(/<link rel="apple-touch-startup-image"[^>]*>\n?/g, ''));
const size = (d) => fs.readdirSync(d, { withFileTypes: true }).reduce((n, e) => n + (e.isDirectory() ? size(path.join(d, e.name)) : fs.statSync(path.join(d, e.name)).size), 0);
console.log('dist-web/ listo (' + (size(dst) / 1048576).toFixed(1) + ' MB, index.html + sprites + íconos). Siguiente: npx cap sync android');
