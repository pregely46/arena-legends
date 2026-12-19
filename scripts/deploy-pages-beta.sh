#!/usr/bin/env bash
# Prepara (NO sube) una copia de PRUEBA en la subcarpeta beta/ de la rama de GitHub Pages, SIN tocar el index.html de la raíz.
# Resultado: https://pregely46.github.io/arena-legends/beta/  (la raíz sigue con la versión anterior).
# Desde v0.9 la copia de prueba es la PWA instalable (manifest.webmanifest + sw.js), con alcance limitado a beta/.
# Uso: scripts/deploy-pages-beta.sh [rama=claude/arena-legends-pages]   y luego:  git push origin <rama>
set -euo pipefail
BRANCH="${1:-claude/arena-legends-pages}"
cd "$(git rev-parse --show-toplevel)"
node scripts/build.cjs --pwa --channel=beta   # PWA (v0.9): dist-pwa/ = index.html + sprites + manifiesto + service worker + íconos
WT="$(mktemp -d)"
trap 'git worktree remove --force "$WT" 2>/dev/null || true' EXIT
git ls-remote --exit-code --heads origin "$BRANCH" >/dev/null 2>&1 || { echo "ERROR: la rama $BRANCH no existe en origin; esta variante sólo agrega beta/ a una rama existente" >&2; exit 1; }
git fetch -q origin "$BRANCH"; git worktree add -q -B "$BRANCH" "$WT" FETCH_HEAD
rm -rf "$WT/beta"; mkdir -p "$WT/beta"   # beta/ se reemplaza entera (así no quedan sprites viejos)
cp -r dist-pwa/. "$WT/beta/"
[ -f tools/latencia/latencia.html ] && cp tools/latencia/latencia.html "$WT/beta/latencia.html"   # medidor de latencia hacia São Paulo/Ohio/Render (página aparte, sin relación con el juego)
printf '# Copia de prueba (beta)\nGenerada por scripts/deploy-pages-beta.sh desde %s. La versión pública está en la raíz.\n' "$(git rev-parse --short HEAD)" > "$WT/beta/README.md"
git -C "$WT" add -A
git -C "$WT" diff --cached --name-only | grep -qv '^beta/' && { echo "ERROR: el cambio tocaría archivos fuera de beta/" >&2; exit 1; } || true
git -C "$WT" commit -q -m "Publicar copia de prueba en beta/ ($(git rev-parse --short HEAD))" -m "Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>
Claude-Session: https://claude.ai/code/session_01MxPrnUxbEuqPC4wVWTc1rw"
echo "Rama lista: $BRANCH ($(git rev-parse --short "$BRANCH")). Subila con: git push origin $BRANCH"
