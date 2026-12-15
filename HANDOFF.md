# HANDOFF — ARENA LEGENDS

Documento de traspaso: permite retomar desde una conversación nueva sin contexto previo. Complementa `CLAUDE.md` (reglas permanentes). **Actualizalo al final de cada sesión.**

Última actualización: 2026-12-15 · Versión del juego: **v0.6** (rama `claude/arena-legends-v0.6-progression`, PR hacia la rama v0.5, **sin fusionar**) · v0.5.x en `claude/arena-legends-v0.5-expansion` (PR #2 abierta, sin fusionar) · `main` = v0.4 migrado.

## v0.6 — Progresión, competitividad e internacionalización (lo más reciente)
Perfil local, 7 rangos con divisiones y puntos, modos Rápida/Clasificatoria/Entrenamiento, XP (100 niveles), maestría por clase, desafíos, 38 logros, 48 cosméticos, jugador azul/rival rojo (también en espejo), 6 idiomas, menú/perfil/clasificación/personajes/resultados renovados, ajustes por categorías con efecto real, tutorial, copia de seguridad. **El combate no cambió.**
- Léelo en este orden: `docs/PROGRESION_V06.md` (reglas y números) → `docs/INTERNACIONALIZACION.md` → `docs/V05_VS_V06.md` (costo) → `docs/TEST_RESULTS_v0.6.txt`.
- Código nuevo: `src/meta/` (lógica pura, probada en Node: `ranks`, `xp`, `profile`, `progress`, `challenges`, `achievements`, `cosmetics`, `classInfo`, `backup`, `types`), `src/i18n/` (diccionarios y `t()`), `src/game/teams.ts` (equipos), `src/game/scenes/{characters,profile,ranking,challenges,achievements,tutorial}.ts`, `widgets.ts`/`screen.ts`/`classPanel.ts`. `src/game/settings.ts` expone `recordMatch(MatchSummary): Report`, único punto por el que una partida entra al progreso (idempotente por `id`).
- Pruebas nuevas: `tests/{profile,meta,i18n}.test.ts`; navegador `teams.py`, `meta.py` (y `touch.py`, `keyboard.py`, `extremes.py`, `ranked.py` adaptados a las pantallas nuevas y al idioma `es-AR`). Capturas: `docs/screenshots_v0.6/` (generadas con `tools/capture/v06.py`).
- **Pendiente humano (no verificable aquí):** probar en iPhone/Android reales, medir FPS en celulares modestos, escuchar el audio, revisar las traducciones con hablantes nativos, probar el balance de puntos con personas, decidir la fusión de PRs (#2 y la de v0.6).
- Despliegue: GitHub Pages (`scripts/deploy-pages.sh` + `git push origin claude/arena-legends-pages`, misma URL). Respaldo de la versión anterior: rama `claude/arena-legends-pages-backup-v0.5.2` (las etiquetas git no se pueden subir desde este entorno).

## Dónde estamos (v0.5)
v0.5 agrega seis luchadores jugables (Guerrero, Mago + Asesino, Arquero, Bárbaro, Pícaro), tres arenas (Coliseo, Ruinas del Reino, Santuario de Hielo), música sintetizada por arena, IA por arquetipo, menú/selección/estadísticas renovados, carga a demanda de atlas y un proyecto Android (Capacitor) **sin compilar**. Detalle: `CHANGELOG.md`, `docs/V04_VS_V05.md`.

### Estado de verificación (ver `docs/TEST_RESULTS_v0.5.txt` para el detalle de la corrida final)
- `tsc` limpio · 173 unitarias · navegador: keyboard, extremes, skin, ranked, touch (producción) + sprites y roster (`--dev`).
- Equilibrio IA vs IA: `docs/BALANCE_RESULTS_v0.5_*`; contraataques marcados (Arquero>Mago, Asesino>Arquero, Mago>Pícaro) documentados, **no** corregidos a la fuerza.

## v0.5.1 — iPhone / GitHub Pages
Ver `docs/DESPLIEGUE_GITHUB_PAGES.md`. Rama de despliegue `claude/arena-legends-pages` (sólo `index.html`); activar Pages a mano (Settings → Pages → Deploy from a branch). Regenerar: `scripts/deploy-pages.sh` + push. Prueba WebKit: `tests/browser/webkit_ios.py` (WebKit se instala con `PLAYWRIGHT_BROWSERS_PATH=<dir> python3 -m playwright install webkit` + libs apt; hace falta permitir `cdn.playwright.dev`).

## v0.5.2 — Audio
Ver `docs/AUDIO.md`. Los MP3/WAV de Pixabay viven sólo en `assets-src/audio-private/` (**ignorado por git**; se regenera con `tools/audio/prepare_audio.py` desde los originales) y se incrustan en el HTML; Kenney (CC0) está en `assets/audio/sfx/`. `scripts/deploy-pages.sh` publica el HTML (con audio) en `claude/arena-legends-pages`. Si se pierde `assets-src/audio-private/`, pedir de nuevo los tres MP3 al usuario.

## Cómo arrancar una sesión nueva
```bash
git checkout claude/arena-legends-v0.6-progression
npm ci
pip install playwright pillow          # sólo pruebas de navegador / sprites
npm run check                          # typecheck + 221 pruebas + build
node scripts/build.cjs --dev           # antes de sprites.py y roster.py
npx tsx tests/matrix.ts 40 normal coliseum --write   # matriz 6×6 (≈ minutos)
```
Lectura mínima: `CLAUDE.md` → este archivo → `KNOWN_ISSUES.md` → `docs/ARQUITECTURA_BASE_REUTILIZABLE.md` si vas a tocar estructura.

## Mapa del repositorio
```
src/sim/        simulación pura (config=TODO el balance y las clases, match, ai, nav, runner)  ← sin Phaser
src/meta/       progresión pura (rangos, XP, perfil, desafíos, logros, cosméticos, copia de seguridad) ← sin Phaser
src/i18n/       6 idiomas: t(), diccionarios, textos de simulación traducidos
src/game/       escenas, atlasSkin (SLOT_ANIM/TRAILS por clase), spritePacks+loader (carga a demanda),
                arenaScene (Ruinas/Santuario), icons, vfx, audio (síntesis + temas), hud, táctil, perfil
scripts/        build.cjs (un solo HTML), android-prepare.cjs
android/        proyecto Capacitor 7 (no compilado)     assets/sprites/ atlas de las 6 clases
tools/          pipeline de sprites (bake_char.py + specs/<clase>.json) y capturas
tests/          *.test.ts unitarias; matrix.ts (36 combinaciones); browser/*.py
docs/           informes, capturas (screenshots_v0.5, comparacion_v04_v05), resultados de balance
```

## Receta: agregar un luchador
`docs/SPRITE_PIPELINE.md` (hornear) → clase en `src/sim/config.ts` (stats, `AbilityDef`, role/strengths/weaknesses/tips) → IA en `src/sim/ai.ts` → `SLOT_ANIM`/`TRAILS`/`CLASS_GLOW` en `atlasSkin.ts` → íconos (`icons.ts`), sonidos (`audio.ts`), `CLASS_COL` (`ui.ts`) → `tests/classes.test.ts`, `tests/roster.test.ts`, `matrix.ts` → `docs/`.

## Limitaciones conocidas (detalle en KNOWN_ISSUES.md)
- Sin medir: FPS/GPU/móvil real, táctil real, audio, balance humano, Safari/iOS. **No hay APK** (SDK bloqueado aquí).
- Coliseo sin rediseñar. Contraataques fuertes en IA vs IA. Espejos Arquero/Pícaro ≈ 2 min. HTML ≈ 17,7 MB.
- Etiqueta `v0.4` creada localmente; su push falló en la migración (reintentar).

## Próximos pasos sugeridos
1. Probar v0.6 a mano (celular, idiomas, clasificatoria, copia de seguridad) y revisar las PR (no fusionadas).
2. Balance con humanos; ajustar contraataques en `src/sim/config.ts` y rehacer matriz.
3. Rediseñar el Coliseo (reutilizar `arenaScene.ts` como base).
4. Compilar el APK en una máquina con Android SDK (`docs/ANDROID_CAPACITOR.md`), firma/ícono propios; **sin publicar ni pagar** sin autorización.
5. Música compuesta/licenciada (CC0) en lugar de la sintetizada.
6. Si algún móvil modesto va lento: regenerar atlas con `--scale 0.5` y/o reducir `MAX_EXTRA`.

## Registro de sesiones
| Fecha | Qué se hizo | Estado |
|---|---|---|
| 2026-12-14 | Migración v0.4 a Claude Code Web | Fusionada a `main` |
| 2026-12-14 | Expansión v0.5 (seis luchadores, arenas, música, Android) | PR abierta, sin fusionar |
| 2026-12-15 | v0.5.1 Pages (iPhone) y v0.5.2 audio | Publicado en Pages; el usuario confirmó que funciona y suena bien |
| 2026-12-15 | v0.6 progresión, clasificación, 6 idiomas, diferenciación de equipos | PR abierta, sin fusionar; Pages actualizado (ver docs/TEST_RESULTS_v0.6.txt) |
