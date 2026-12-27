# Renovación gráfica del combate (v0.10, paquetes 06 y 07)

Estado: integrado en la rama `claude/arena-legends-v0.8-online`; publicado **sólo en `beta/`**. La simulación, el servidor, el protocolo, la economía y el balance **no se tocaron**.

## 1. Qué hay y dónde

| Pieza | Archivos | Notas |
|---|---|---|
| Pipeline de arte de combate | `tools/assets/prepare_combat_art.py` | Valida medidas/alfa de los PNG de los paquetes 06 y 07 y escribe WebP en `assets/arenas`, `assets/fx`, `assets/ui/combat`. Los PNG fuente **no** se versionan. Informe en `tools/assets/prepare_combat_report.json` (26 archivos, ≈0,9 MB). |
| Tablas puras de arenas | `src/game/arenaPieces.ts` | Qué pieza dibuja cada obstáculo (por radio físico) y qué piezas compartidas usa cada arena. Sin Phaser: la usan las pruebas. |
| Carga por arena | `src/game/combatArt.ts` | `ensureArena`, `ensureFx`, `arenaNeedsLoad`, `fxNeedsLoad`, `fxTex`. Sólo se carga la arena que se va a jugar (LRU `arena:16`, `fx:2`, `hud:8`). |
| Escenario por capas | `src/game/arenaLayers.ts` | Base 1720×720, emblema, sombras, obstáculos anclados por profundidad, braseros/antorchas/estandartes animados, capa de luz ADD y partículas ambientales por arena. |
| Efectos | `src/game/vfx.ts` (`blast`, estela `trail`, texturas del atlas) y los `case` de `scenes/fight.ts` | Atlas `art:fx` (12 fotogramas). Con respaldo a las texturas procedurales. |
| HUD | `src/game/hud.ts` | Íconos de tamaño fijo (`ICON_PX`, `popFactor`), placa translúcida bajo la barra de habilidades. |

## 2. Reglas que se respetaron

- **El gráfico se adapta a la física, nunca al revés.** `tests/art.test.ts` cruza `ARENAS` (suelo, radios de columnas) con las piezas y sus anclas: cada obstáculo físico tiene su pieza, `pie/2 ≈ radio` (±8 px) y el suelo del arte coincide con el suelo de la simulación. Se comprobó además con una superposición de círculos de colisión sobre las capturas (`docs/screenshots_v0.10c/`).
- **Arenas:** coordenadas lógicas intactas (1280×720); las bases miden 1720×720 centradas en (640, 360) para el ultrapanorámico.
- **VFX:** tamaños de proyectil ligados a su radio físico (`p.r`); duración y movimiento vienen de la simulación. ADD sólo en lo luminoso (bolas, orbes, destellos, anillos); flechas, dagas y humo en NORMAL. Sin texturas nuevas por fotograma; `blast` usa un pool de 10 sprites; `reduceEffects` lo desactiva.
- **Calidad gráfica:** `settings.quality` y `reduceEffects` regulan la ambientación (`ambienceLevel()`: 0 apagada, 1 media, 2 alta) y las partículas.

## 3. Arte de los paquetes que NO se usó (y por qué)

- `arena_*_front` (capas frontales): idénticas a la base por debajo de y=628 y los pies nunca cruzan esa línea; no hay oclusión posible.
- `floor_*_tile` y `deco_emblem_*`: el emblema se dibuja con el *decal* (el LEEME pide uno u otro, no ambos).
- `deco_crowd_strip`: la base del Coliseo ya trae el público.
- Botones de menú: se mantiene el lobby aprobado.
- Marcos `hud_*` del pack 07: se convirtieron y quedan disponibles (`hud:*`, carga diferida) pero **no se usan**: el HUD actual (barras con fantasma de daño, vida baja pulsante, estados, íconos) ya cumple y los marcos dorados recargarían la interfaz (lo pidió el dueño: nada de exceso de señales ni bordes dorados).

## 4. Cómo renovar modelos, armas o animaciones sin tocar el motor de combate

El motor sólo habla con las vistas a través de dos contratos, así que un modelo nuevo es una *skin* nueva:

1. **`ViewState`** (`src/game/fighterView.ts`): datos mínimos por cuadro (posición, orientación, estados, habilidad en curso y su progreso). Lo construye `viewState(fighter, match, alpha)`; la simulación nunca importa una vista.
2. **`CharacterSkin`** (`src/game/skin.ts`): `createSkin(scene, cls, side, look)` decide qué máscara visual dibuja a un luchador: `AtlasSkin` (hoy, atlas de 8 direcciones horneados), `SpriteSkin` (hojas legadas) o `FighterView` (procedural de respaldo).
   - **Modelo/animaciones nuevas:** hornear los atlas con `tools/sprites/` (`docs/SPRITE_PIPELINE.md`) y registrar el paquete en `spritePacks.ts`; el mapeo habilidad→animación vive en `atlasSkin.ts` (`SLOT_ANIM`). No hace falta cambiar `match.ts` ni la IA.
   - **Otra técnica (por ejemplo esqueletos 2D):** crear una clase que implemente `CharacterSkin` y devolverla desde `createSkin` según `skinMode.kind`.
   - **Armas y apariencias:** capas cosméticas data-driven en `src/shop` + `lookArt`/`atlasSkin` (la simulación no las conoce).
3. **Efectos por habilidad:** `Vfx` expone verbos (`burst`, `blast`, `shockwave`, `slash`, `flare`, `syncProjectiles`) y `fight.ts` los llama desde el evento de la simulación. Cambiar el look de una habilidad es cambiar el fotograma del atlas `fx` o el verbo del `case` correspondiente.
4. **Arenas:** una arena nueva = entrada en `ARENAS` (física) + `PIECE_BY_RADIUS`/`SHARED_BY_ARENA` + carpeta en `assets/arenas/` + línea en `prepare_combat_art.py`; `buildArtScenery` la dibuja y, si falta el arte, se cae al escenario procedural.

## 5. Pruebas nuevas o adaptadas

- `tests/art.test.ts`: +3 pruebas (arenas vs física, atlas de VFX, marcos de HUD) y barrido «sin PNG/JPG» ampliado.
- `tests/browser/hud_icons.py` (55 comprobaciones): los 6 luchadores en PC y móvil emulado (844×390, 1560×720), con varias habilidades recargándose a la vez; tamaño constante de íconos. Reproduce el error original (íconos de 160 px que quedaban en 128 px) sobre la compilación anterior.
- `tests/browser/perf_combat.py`: FPS, CPU de `update`/`render`, memoria JS, texturas y tiempo de carga por arena y calidad. Resultados: `docs/perf/combate_antes.json` y `combate_despues.json` (ver sección 6).

## 6. Rendimiento (renderizado por software, sin GPU)

Ver tabla en `docs/perf/RESUMEN.md`. Las cifras de FPS absolutas **no** representan un teléfono ni una GPU; sólo son comparables entre «antes» y «después» en este mismo entorno.
