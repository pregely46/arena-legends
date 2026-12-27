# Inventario funcional de arte de combate — v0.10.1

Estado: HEAD de esta entrega. Fuente: `assets/arenas/arenas.json`, `docs/COMBATE_V010.md` §3, `ASSET_LICENSES.md`. Pesos son los de los `.webp` versionados (sin base64).

## Arenas (geometría = `ARENAS` en `src/sim/config.ts`; el arte nunca la define)

| Arena | Piezas usadas (peso) | Capas / ambiente | Licencia / origen | Sin usar |
|---|---|---|---|---|
| Coliseo | `base` 277 KB, `decal` 50 KB, `light` 13 KB, `column` 6 KB + compartidas | base → decal (emblema) → piezas con pie → luz; antorchas/braseros/banderas compartidos; público incluido en la base | Arte original generado con ChatGPT ImageGen a partir de la dirección aprobada por el dueño; convertido a WebP por `tools/assets/prepare_combat_art.py`. Sin recursos de terceros | `front`, `tile`, `emblem`, `crowd_strip` (ver abajo) |
| Ruinas | `base` 184 KB, `decal` 38 KB, `light` 7 KB, `pillar` 3 KB, `wall_s/m/l` 7 KB | ídem; vegetación sólo en el arte | ídem | ídem |
| Santuario | `base` 138 KB, `decal` 55 KB, `light` 13 KB, `crystal` 9 KB, `spike_a/b` 7 KB | ídem; nieve como partículas (nivel de calidad 0/1/2) | ídem | ídem |
| Compartido | `torch` 2 KB, `brazier` 4 KB, `banner_blue/red` 7 KB | — | ídem | — |

Total de arenas: ≈ 868 KB; efectos (`assets/fx`) 108 KB; `assets/ui/combat` 28 KB.

## Recursos del pack 06/07 deliberadamente NO usados

| Recurso | Motivo | Se reevaluó en v0.10.1 |
|---|---|---|
| `arena_*_front` (capas frontales) | idéntica a la base por debajo de y = 628 y los pies nunca cruzan esa línea: no hay oclusión posible | Sí: se mantiene descartado (sin hipótesis nueva) |
| `floor_*_tile`, `deco_emblem_*` | el emblema ya se dibuja con el *decal*; usar ambos duplica | Se mantiene |
| `deco_crowd_strip` | la base del Coliseo ya trae el público | Se mantiene |
| `hud_*` (marcos) | el HUD actual cumple; los marcos dorados recargan la interfaz (pedido del dueño) | Se mantiene |
| Botones de menú | se conserva el lobby aprobado | Se mantiene |

**Registro de rechazados v0.10.1:** no se incorporó ningún recurso nuevo; no hubo arte nuevo que registrar. Ningún recurso de terceros.

## Luchadores (seis, conservados)

Atlas WebP en `assets/sprites/<clase>/` (generados y versionados; `git diff` de esa carpeta contra la base: vacío en esta entrega). Guerrero, Mago, Asesino, Arquero y Pícaro con el rehorneado v0.10 (`ARENA_AL8=1`); Bárbaro con su atlas anterior. Modelos KayKit CC0 en `assets-src/` (no viajan en el juego). No se usó `Knight_Pilot.glb` ni se remodeló nada.

## Audio

Muestras de `assets/audio/sfx/*.wav` derivadas con `tools/audio/derive_v010.py` + síntesis; ambiente v0.10.1 100 % sintetizado (sin archivos): `docs/AUDIO_V0101.md`.

## Respaldo si falta arte opcional

`combatArt.ts` carga por arena y, si falta una pieza, cae al dibujo procedimental anterior (`arenaArt.ts`); cubierto por `tests/art.test.ts`.
