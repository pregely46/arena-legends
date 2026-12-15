// Prepara la carpeta que Capacitor empaqueta (dist-web/): compila el juego y copia el HTML único.
// Uso: node scripts/android-prepare.cjs   (luego: npx cap sync android)
const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '..');
execFileSync(process.execPath, [path.join(__dirname, 'build.cjs')], { cwd: root, stdio: 'inherit' });
fs.mkdirSync(path.join(root, 'dist-web'), { recursive: true });
fs.copyFileSync(path.join(root, 'dist', 'index.html'), path.join(root, 'dist-web', 'index.html'));
console.log('dist-web/index.html listo (' + Math.round(fs.statSync(path.join(root, 'dist-web', 'index.html')).size / 1024) + ' KB). Siguiente: npx cap sync android');
