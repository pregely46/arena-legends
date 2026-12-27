# DEVELOPMENT_STATE — ARENA LEGENDS

## v0.8 — Multijugador online y competición real (2026-12-16)
**Estado:** implementada y verificada **en local** (servidor real + PostgreSQL local + doble del protocolo de Supabase); sin Render/Supabase reales ni celulares físicos. Rama `claude/arena-legends-v0.8-online`, PR hacia la rama v0.7 (**sin fusionar**). Detalle: `HANDOFF.md`, `docs/ONLINE_V08.md`, `docs/TEST_RESULTS_v0.8.txt`.

| Fase | Contenido | Estado |
|---|---|---|
| F1 | Auditoría y arquitectura (`docs/ONLINE_V08.md`) | Hecha |
| F2 | Servidor autoritativo, salas privadas, predicción, revancha, reconexión | Hecha; dos clientes de navegador reales (`online.py`, `webkit_online.py`) |
| F3 | Render: `render.yaml`, `/health`, variables, apagado ordenado, carga 2/4/10/20 y latencia 50–250 ms | Hecha en local; Render real sin probar |
| F4 | Supabase: migraciones, RLS, Auth, perfil | Hecha; probada contra PostgreSQL local y un doble de Supabase |
| F5 | Economía online (regalo, tienda, equipamiento) separada de la local | Hecha (local) |
| F6 | Cola casual, clasificatoria Elo, ranking (mundial/país/amigos/personaje), historial | Hecha (local) |
| F7 | Amigos, invitaciones, presencia | Hecha (local); sin chat/voz/gremios (a propósito) |
| F8 | Seguridad, i18n 6 idiomas, regresión v0.7, docs, PR | Hecha; Pages no actualizada (sin servidor verificado) |

## v0.6 — Progresión, competitividad e internacionalización (2026-12-15)
**Estado:** implementada y verificada en el entorno de desarrollo (ver `docs/TEST_RESULTS_v0.6.txt`). Rama `claude/arena-legends-v0.6-progression`, PR hacia `claude/arena-legends-v0.5-expansion` (**sin fusionar**); nada se tocó en `main`. Detalle de diseño: `docs/PROGRESION_V06.md`, `docs/INTERNACIONALIZACION.md`; costo: `docs/V05_VS_V06.md`.

| Fase | Contenido | Estado |
|---|---|---|
| F1 | Almacenamiento versionado, migración v1/v2→v3, recuperación, copia de seguridad, `src/meta/` | Hecha y probada (unitarias + `meta.py`) |
| F2 | Jugador azul / rival rojo (shader selectivo, anillos, marcas, equipos) | Hecha; 6 espejos y 4 cruces con píxeles (`teams.py`) |
| F3 | 6 idiomas con detección, respaldo, persistencia y pruebas de claves | Hecha; traducciones sin revisión nativa |
| F4 | Rangos, puntos, XP, niveles, maestría | Hecha; balance de puntos sin probar con humanos |
| F5 | Desafíos, 38 logros, 48 cosméticos | Hecha |
| F6 | Menú, perfil, clasificación, historial, personajes, selección, resultados | Hecha (capturas reales) |
| F7 | Ajustes por categorías con efecto real, tutorial, táctil/móvil | Hecha; sin celular real |
| F8 | Pruebas, documentación, build, PR, Pages | Ver HANDOFF |

**Qué no cambió:** el combate (clases, arenas, habilidades, IA, animaciones, controles, música, SFX). Sólo se sumaron contadores de estadísticas en `src/sim/match.ts`.

**No verificado:** iPhone/Android reales (sólo Chromium y WebKit de Linux automatizados), GPU/FPS, audio a oído, jugadores humanos, balance de puntos, calidad de las traducciones.

---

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
