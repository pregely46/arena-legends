# Estrategia de ramas y fusión (v0.5 → v0.8)

**Nada se fusiona a `main` sin tu orden.** Esta es la propuesta; no se ejecutó ninguna fusión.

## Situación actual (apiladas, cada PR sobre la anterior)

```
main (v0.4)
 └─ PR #2  claude/arena-legends-v0.5-expansion      → main
     └─ PR #3  claude/arena-legends-v0.6-progression → v0.5
         └─ PR #4  claude/arena-legends-v0.7-shop    → v0.6
             └─ PR nueva  claude/arena-legends-v0.8-online → v0.7
```

Ramas auxiliares: `claude/arena-legends-pages` (sólo `index.html` de producción; es lo que sirve GitHub Pages), `…-pages-backup-v0.5.2` y `…-backup-v0.6` (puntos de restauración de Pages), `claude/arena-legends-migration-setup-i28gus` (rama de arranque de las sesiones; conserva la preparación inicial).

## Recomendación

1. **Fusionar en orden, de abajo hacia arriba:** #2 → main, luego retargetear #3 a `main` y fusionar, luego #4, luego la de v0.8. Cada una conserva su historial legible (un commit por tema). GitHub reapunta la base automáticamente al borrar la rama fusionada; si no lo hace, cambiar la base de la PR a `main` desde la propia PR.
2. **Antes de fusionar v0.8**, activar el despliegue (Render + Supabase, ver `docs/DESPLIEGUE_RENDER_SUPABASE.md`) y recién entonces cambiar la rama de Render de `claude/arena-legends-v0.8-online` a `main`.
3. **Pages:** se actualiza sólo cuando exista un servidor verificado (`online.config.json` con `serverUrl` real). Mientras tanto Pages queda en v0.7 (offline completo). Restaurar = apuntar la rama de Pages al backup correspondiente.
4. **No reescribir historia** ni forzar pushes en ninguna rama compartida.
5. Si preferís menos pasos: fusionar la PR de v0.8 *tal cual* ya contiene v0.5–v0.7 (está apilada); GitHub marcará las PR anteriores como fusionadas. Es válido, pero pierde la revisión por versión.

## Riesgos conocidos
- `origin/main` es ancestro directo de la rama v0.5 (verificado con `git merge-base --is-ancestor`): la primera fusión (#2) es un avance limpio, sin conflictos esperables.
- El HTML de producción creció de ≈26 MB (v0.6) a ≈34 MB (v0.7/v0.8). v0.8 agrega sólo ≈0,12 MB frente a v0.7 (34.633.647 → 34.752.380 B, +0,3 %).
