#!/usr/bin/env bash
# REVERSA de la raíz de Pages a la v0.7 (respaldo en v0.7/index.html). Prepara (NO sube) el commit. Requiere autorización expresa del dueño.
# Deja en la raíz: index.html = v0.7, sw.js = service worker de reversa (desinstala la PWA en los celulares que la tengan) y quita el resto de la PWA.
# No toca beta/ ni v0.7/. Uso: scripts/rollback-pages-root.sh [rama=claude/arena-legends-pages]   y luego:  git push origin <rama>
set -euo pipefail
BRANCH="${1:-claude/arena-legends-pages}"
cd "$(git rev-parse --show-toplevel)"
WT="$(mktemp -d)"; trap 'git worktree remove --force "$WT" 2>/dev/null || true' EXIT
git fetch -q origin "$BRANCH"; git worktree add -q -B "$BRANCH" "$WT" FETCH_HEAD
[ -f "$WT/v0.7/index.html" ] || { echo "ERROR: no hay respaldo en v0.7/index.html" >&2; exit 1; }
rm -rf "$WT/assets" "$WT/icons" "$WT/splash" "$WT/manifest.webmanifest"
cp "$WT/v0.7/index.html" "$WT/index.html"
cp scripts/pwa/sw-killswitch.js "$WT/sw.js"   # dejar este archivo un tiempo (semanas): los celulares lo recogen la próxima vez que abran el juego
git -C "$WT" add -A
git -C "$WT" diff --cached --name-only | grep -q '^beta/' && { echo "ERROR: tocaría beta/" >&2; exit 1; } || true
git -C "$WT" commit -q -m "Revertir la raíz de Pages a la v0.7 (respaldo v0.7/) y desinstalar la PWA de los celulares" -m "Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>
Claude-Session: https://claude.ai/code/session_01MxPrnUxbEuqPC4wVWTc1rw"
echo "Rama lista: $BRANCH ($(git rev-parse --short "$BRANCH")). Subila con: git push origin $BRANCH"
