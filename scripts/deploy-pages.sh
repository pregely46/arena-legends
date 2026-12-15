#!/usr/bin/env bash
# Prepara (NO sube) la rama de GitHub Pages con la compilación de producción.
# Uso: scripts/deploy-pages.sh [rama=claude/arena-legends-pages]   y luego:  git push origin <rama>
set -euo pipefail
BRANCH="${1:-claude/arena-legends-pages}"
cd "$(git rev-parse --show-toplevel)"
node scripts/build.cjs
WT="$(mktemp -d)"
trap 'git worktree remove --force "$WT" 2>/dev/null || true' EXIT
if git ls-remote --exit-code --heads origin "$BRANCH" >/dev/null 2>&1; then
  git fetch -q origin "$BRANCH"; git worktree add -q -B "$BRANCH" "$WT" FETCH_HEAD
else
  git worktree add -q --detach "$WT"; git -C "$WT" checkout -q --orphan "$BRANCH"; git -C "$WT" rm -rfq . || true
fi
cp dist/index.html "$WT/index.html"
touch "$WT/.nojekyll"
printf '# ARENA LEGENDS (compilación para GitHub Pages)\nGenerado por scripts/deploy-pages.sh desde %s. No editar a mano.\n' "$(git rev-parse --short HEAD)" > "$WT/README.md"
git -C "$WT" add -A
git -C "$WT" commit -q -m "Publicar compilación de producción de ARENA LEGENDS ($(git rev-parse --short HEAD))" -m "Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>
Claude-Session: https://claude.ai/code/session_01MxPrnUxbEuqPC4wVWTc1rw"
echo "Rama lista: $BRANCH ($(git rev-parse --short "$BRANCH")). Subila con: git push origin $BRANCH"
