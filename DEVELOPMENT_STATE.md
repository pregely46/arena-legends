> **Nota v0.5:** este archivo es la foto histórica de v0.4. El estado vigente está en `HANDOFF.md`, `CHANGELOG.md` y `docs/V04_VS_V05.md`.

# DEVELOPMENT_STATE — ARENA LEGENDS v0.4

Última actualización: 2026-12-14. Para retomar sin repetir instrucciones.

## Estado
v0.4 entregada. Copias intactas: v0.1, v0.2, v0.3 (etiquetas git `v0.2`, `v0.3`, `v0.4`; respaldos `arena-legends-v0.1-backup`, `...v0.2-backup`, `...v0.3-backup`).

| Etapa v0.4 | Estado |
|---|---|
| A recursos (KayKit CC0 del usuario) | Hecha; Benchmoth revisado, **no usado** (licencia conservada) |
| B pipeline de sprites | Hecha y reproducible; Blender sin probar |
| C personajes (Guerrero, Mago) | Hecha; sin clases extra |
| D visual (suelo, estelas, retratos, menú) | Parcial (ver V03_VS_V04) |
| E jugabilidad/IA/equilibrio | Hecha (IA vs IA); sin datos humanos |
| F móvil | Joystick, diagnóstico y cancelaciones hechos; falta celular real y Capacitor |
| G pruebas, documentación, paquete | Hecha |

## Próximos pasos sugeridos
1. Jugarlo en un celular real y en un teclado real; anotar fluidez, tamaño de botones, FPS. Si va lento: `--scale 0.5` en `bake_char.py` y recompilar.
2. Rediseño de HUD/estadísticas/ajustes y coliseo (columnas/arcos/multitud) con la misma arquitectura.
3. Música y efectos de sonido reales (hoy sintetizados).
4. Agregar el Asesino (`Rogue.glb`) con `docs/SPRITE_PIPELINE.md` → "Agregar una clase nueva".
5. Capacitor (`docs/ANDROID_CAPACITOR.md`) sólo cuando 1 esté validado.

## Decisiones técnicas (además de las de v0.3, que siguen vigentes)
- El juego sigue siendo 2D (Phaser 3.90 + TypeScript + esbuild → un único `dist/index.html`, ≈8,3 MB). three.js r170 es devDependency de herramientas.
- `AtlasSkin` es la máscara por defecto; `FighterView` (procedural) queda como respaldo si falta el paquete; `SpriteSkin` (hojas legadas) sigue disponible.
- Cámara de bake: ortográfica, 22°, 56 px/unidad, celda 224, `--scale 0.75`, 8 direcciones (N, NE, E, SE, S, SO, O, NO) con `dirIndex(angle)=((round(angle/(π/4))+2)%8+8)%8`.
- Sincronía: animación separada de movimiento/hitbox/daño/recarga (la simulación manda; `castProgress` reparte los cuadros hasta el cuadro de impacto).
- IA: `NavField` (rejilla de 24 px, margen 52, Dijkstra) + `AiProfile.{track,chase,comboChance}`.
- Entrada: `inputGrace.ts` (70 ms de tolerancia al soltar diagonales). Joystick sin recorte del centro.
- Para compilar sprites en el juego: `scripts/build.cjs` lee `assets/sprites/*/` y los incrusta (`__SPRITE_PACKS__`). `--dev` expone `window.__ATLAS` con `?debug=1`.

## Archivos clave
`tools/sprites/*`, `assets/sprites/*`, `assets-src/*`, `src/game/{atlasSkin,spritePacks,skin,inputGrace,touch,arenaArt,portraits}.ts`, `src/sim/{nav,ai}.ts`, `tests/browser/sprites.py`, `tools/capture/*`, `docs/*`, `licenses/*`.
