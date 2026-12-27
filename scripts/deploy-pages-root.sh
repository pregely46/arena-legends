#!/usr/bin/env bash
# Prepara (NO sube) la publicación de la PWA estable en la RAÍZ de GitHub Pages (https://pregely46.github.io/arena-legends/).
# Requiere autorización expresa del dueño (CLAUDE.md «Límites»; dada para v0.9.0 el 2026-12-19). Qué hace:
#  1) conserva la v0.7 que hoy está en la raíz como copia funcional en v0.7/ (si todavía no existe) — se comprueba que sea EXACTAMENTE la v0.7 conocida;
#  2) reemplaza SÓLO los archivos de la raíz que son de la PWA (index.html, assets/, icons/, splash/, manifest.webmanifest, sw.js);
#  3) no toca beta/ (entorno de prueba de futuras versiones) ni v0.7/ si ya existe.
# Uso: scripts/deploy-pages-root.sh [rama=claude/arena-legends-pages]   y luego:  git push origin <rama>
set -euo pipefail
BRANCH="${1:-claude/arena-legends-pages}"
V07_BLOB="6c66893c669803baadfb9b0b29a58ea41f9c1d56"   # git hash-object del index.html de la v0.7 publicada
cd "$(git rev-parse --show-toplevel)"
node scripts/build.cjs --pwa   # canal estable (nombre «ARENA LEGENDS»)
WT="$(mktemp -d)"
trap 'git worktree remove --force "$WT" 2>/dev/null || true' EXIT
git ls-remote --exit-code --heads origin "$BRANCH" >/dev/null 2>&1 || { echo "ERROR: la rama $BRANCH no existe en origin" >&2; exit 1; }
git fetch -q origin "$BRANCH"; git worktree add -q -B "$BRANCH" "$WT" FETCH_HEAD
if [ ! -f "$WT/v0.7/index.html" ]; then
  [ "$(git hash-object "$WT/index.html")" = "$V07_BLOB" ] || { echo "ERROR: el index.html de la raíz no es la v0.7 conocida y no hay respaldo en v0.7/; no se publica" >&2; exit 1; }
  mkdir -p "$WT/v0.7"; cp "$WT/index.html" "$WT/v0.7/index.html"
  printf '# Respaldo de la v0.7\nCopia funcional de la versión publicada antes de la v0.9.0 (un solo HTML, sin service worker). Disponible en ./v0.7/index.html\n' > "$WT/v0.7/README.md"
fi
BEFORE_BETA="$(git -C "$WT" rev-parse HEAD:beta)"
rm -rf "$WT/assets" "$WT/icons" "$WT/splash" "$WT/index.html" "$WT/manifest.webmanifest" "$WT/sw.js"
cp -r dist-pwa/. "$WT/"
[ "$(git -C "$WT" rev-parse HEAD:beta)" = "$BEFORE_BETA" ] || { echo "ERROR: beta/ cambió" >&2; exit 1; }
printf '# ARENA LEGENDS (GitHub Pages)\nRaíz: v0.9.0 (PWA instalable), generada por scripts/deploy-pages-root.sh desde %s.\n- beta/ : entorno de prueba de las próximas versiones (scripts/deploy-pages-beta.sh)\n- v0.7/ : respaldo funcional de la versión anterior (reversa: scripts/rollback-pages-root.sh)\nNo editar a mano.\n' "$(git rev-parse --short HEAD)" > "$WT/README.md"
git -C "$WT" add -A
git -C "$WT" diff --cached --name-only | grep -q '^beta/' && { echo "ERROR: el cambio tocaría beta/" >&2; exit 1; } || true
git -C "$WT" commit -q -m "Publicar ARENA LEGENDS v0.9.0 (PWA) en la raíz; respaldo de la v0.7 en v0.7/ ($(git rev-parse --short HEAD))" -m "Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>
Claude-Session: https://claude.ai/code/session_01MxPrnUxbEuqPC4wVWTc1rw"
echo "Rama lista: $BRANCH ($(git rev-parse --short "$BRANCH")). Subila con: git push origin $BRANCH"
