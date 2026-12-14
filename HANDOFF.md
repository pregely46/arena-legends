# HANDOFF — ARENA LEGENDS

Documento de traspaso: permite retomar desde una conversación nueva sin contexto previo. Complementa `CLAUDE.md` (reglas permanentes). **Actualizalo al final de cada sesión.**

Última actualización: 2026-12-14 · Versión del juego: **v0.4** · Hito actual: **migración a Claude Code Web verificada**.

## Dónde estamos
- El proyecto vino de Claude en Chrome como `arena-legends-v0.4-codigo-fuente.zip`. Se extrajo en la raíz del repo; el commit `Importar ARENA LEGENDS v0.4` contiene el código original sin modificaciones (salvo que se omitieron los `.pyc`). El ZIP sigue disponible en el historial de git (commit `019b85e`).
- Cambios de la migración (commit aparte): `.gitignore` completo, `CLAUDE.md`, `HANDOFF.md`, versión de `package.json` 0.3.0 → 0.4.0 (estaba desfasada), rutas de las pruebas de navegador hechas portables (apuntaban a `/home/claude/...`), y el ZIP quitado del árbol de trabajo.
- **No se desarrolló ninguna funcionalidad nueva.** No se regeneró ningún sprite.

## Verificación de la migración (2026-12-14, entorno Claude Code Web)
| Comprobación | Resultado |
|---|---|
| `npm ci` | OK, 0 vulnerabilidades |
| `tsc --noEmit` (TypeScript 7.0.2) | Sin errores |
| `npm test` | 129/129 |
| `npm run build` | `dist/index.html` ≈8,1 MB; `THIRD_PARTY_LICENSES.txt` se regenera idéntico |
| keyboard / extremes / skin / ranked / touch (Chrome real, WebGL por software) | 30/30 · 24/24 · 11/11 · 23/23 · 45/45 |
| sprites (build `--dev`) | 52/52 |
| Escaneo de credenciales/datos personales | Nada hallado (sin `.env`, claves, tokens ni correos) |
Coincide exactamente con la línea base de `KNOWN_ISSUES.md`. No se ejecutaron `tests/balance.ts`, `bench.ts`, `perf.py` ni el pipeline `bake_char.py`/Blender (no hacía falta para validar la migración).

## Cómo arrancar una sesión nueva
```bash
git checkout claude/arena-legends-migration-setup-i28gus   # o la rama que se indique
npm ci
pip install playwright pillow          # sólo para pruebas de navegador / sprites
npm run check                          # typecheck + 129 pruebas + build
```
Lectura mínima: `CLAUDE.md` → este archivo → `KNOWN_ISSUES.md`. Sólo si el trabajo lo requiere: `DEVELOPMENT_STATE.md`, `docs/SPRITE_PIPELINE.md`, `docs/V03_VS_V04.md`.

## Mapa del repositorio
```
src/sim/        simulación pura (config/match/ai/nav/runner/geometry)  ← sin Phaser
src/game/       escenas, skins/atlas, HUD, táctil, audio, perfil
scripts/        build.cjs (empaquetado a un solo HTML)
assets/sprites/ atlas WebP generados (Guerrero, Mago)   assets-src/ modelos KayKit CC0
tools/          pipeline de sprites (Python+three.js) y capturas
tests/          unitarias (*.test.ts), balance (*.ts), navegador (browser/*.py)
docs/ licenses/ documentación, resultados de balance, licencias
```

## Limitaciones conocidas (resumen; detalle en KNOWN_ISSUES.md)
- Sin medir: FPS reales en GPU/móvil, memoria de texturas (≈64 MB calculados), táctil en celular real, audio, balance con humanos, Safari/iOS.
- Arte: sólo Guerrero y Mago; HUD/estadísticas/ajustes y arena sin rediseño; sin música real.
- Blender (`blender_bake.py`) sin ejecutar. Capacitor/Android: sólo guía, sin proyecto.
- Referencias a carpetas `capturas/` y `combates/` en `PROJECT_STATUS.md` que **no** vinieron en el ZIP (eran evidencia visual; `screenshots/` sí está).
- `tests/browser/perf.py` y `tools/capture/*.py` no se ejecutaron en la migración.

## Próximos pasos sugeridos (a decidir con el usuario; ninguno iniciado)
1. Revisar y aprobar la PR de migración → fusionar a `main`.
2. Validación humana: probar en teclado y celular reales (fluidez, tamaño de botones, FPS). Si va lento: regenerar con `--scale 0.5`.
3. Rediseño de HUD/estadísticas/ajustes y arena (columnas/arcos/multitud).
4. Música y efectos reales (hoy sintetizados).
5. Nueva clase (Asesino con `Rogue.glb`) siguiendo `docs/SPRITE_PIPELINE.md` → "Agregar una clase nueva".
6. Capacitor/Android sólo tras validar 2 (sin publicar ni comprar).
7. Base reutilizable para otros juegos: extraer lo genérico (paso fijo, pipeline de sprites, entrada táctil, perfil) cuando haya un segundo juego que lo justifique; hoy no está separado.

## Registro de sesiones
| Fecha | Qué se hizo | Estado |
|---|---|---|
| 2026-12-14 | Migración: extracción, verificación completa, CLAUDE.md, HANDOFF.md, .gitignore, commits y PR | Hecho; pendiente revisión humana |
