# Base tecnológica reutilizable — v0.5

Objetivo: que otro juego móvil independiente pueda partir de estos módulos sin arrastrar ARENA LEGENDS. Regla de oro que ya se cumple: **la simulación no importa Phaser ni el DOM**; todo lo visual/entrada vive en `src/game/` y sólo *lee* el estado de la simulación.

| Módulo | Archivos | Qué hace | Dependencias | Cómo reutilizarlo |
|---|---|---|---|---|
| **Simulación determinista** | `src/sim/match.ts`, `runner.ts`, `geometry.ts` | Paso fijo 1/60 s, combate, estados, proyectiles, trampas, humo, zonas, canalizaciones; eventos tipados (`SimEvent`) que consumen la vista y el audio | Ninguna (Node/navegador) | Cambiar `config.ts` (habilidades por datos: `AbilityDef`) para otro juego de combate; se prueba en Node |
| **Configuración / balance** | `src/sim/config.ts` | TODO el balance: clases, habilidades (23 tipos de datos), reglas (`RULES`), arenas (`ARENAS`, `useArena`) | Ninguna | Añadir una clase = añadir un objeto `ClassDef` (+ sprites + icono) |
| **IA** | `src/sim/ai.ts`, `nav.ts` | IA por arquetipo (cuerpo a cuerpo, mago, asesino, arquero, bárbaro, pícaro), campo de navegación alrededor de obstáculos, esquiva de telegrafiados, tres dificultades sin ventajas ocultas | `sim/` | Reutilizar `nav.ts` (rejilla de distancias) y el patrón `decide()` |
| **Colisiones** | `src/sim/geometry.ts` | Círculo/segmento/columnas, `segmentBlocked`, `resolveStatic`, RNG con semilla | Ninguna | Directo |
| **Entrada: teclado** | `src/game/inputGrace.ts`, `settings.ts` (teclas remapeables), `nav.ts` (menús por teclado) | Tolerancia de diagonales, remapeo, navegación de menús | Phaser (sólo `nav.ts`) | Directo |
| **Entrada: táctil / joystick** | `src/game/touch.ts`, `touchLayout.ts`, `layout.ts` | Joystick flotante, botones por habilidad con enfriamiento, multitáctil, cancelaciones del sistema, adaptación 16:9 → 2,4:1 | Phaser | `TouchControls(scene, clase, hooks)`; el diseño (`touchLayout.ts`) es puro y tiene pruebas |
| **Pipeline de sprites** | `tools/sprites/*`, `docs/SPRITE_PIPELINE.md` | Modelo 3D → 8 direcciones → atlas WebP + manifiesto; teñido por matiz, armas por `handslot`, retratos | three.js (sólo herramienta), Playwright, Chrome | `bake_char.py especificacion.json --scale 0.75`; una clase nueva = un JSON |
| **Animación 2D** | `src/game/atlasSkin.ts`, `dirs.ts`, `spritePacks.ts` | Máscara de atlas de 8 direcciones sincronizada con los eventos de la simulación (cuadro de impacto = instante del golpe), estelas, auras de estados | Phaser | `SLOT_ANIM[clase]` mapea habilidad → animación del manifiesto |
| **Carga de atlas a demanda** | `spritePacks.ts` (`ensurePacks`), `loader.ts` | Carga perezosa con tope de memoria (residentes + 2), carga compartida entre pedidos simultáneos | Phaser | `startWithPacks(scene, 'fight', datos, ids)` |
| **Partículas y efectos** | `src/game/vfx.ts` | Pools de partículas con tope, ondas, estelas, destellos, textos de daño, sacudida, pausa de impacto, indicadores de suelo (zonas, trampas, humo, lluvia), proyectiles dibujados | Phaser, `settings` | `Vfx(scene)` + eventos de la simulación |
| **Audio** | `src/game/audio.ts` | Efectos y música sintetizados con Web Audio (sin archivos), temas por escenario, buses de volumen independientes (general/música/efectos), puerta anti-saturación | Navegador | `audio.play('nombre')`; añadir un caso al `switch` |
| **UI** | `src/game/ui.ts`, `hud.ts`, `badges.ts`, `portraits.ts`, `icons.ts`, `art.ts`, `canvasUtil.ts` | Botones, paneles, retratos hexagonales, iconos de habilidad por código, HUD con barras angulares y estados | Phaser | Reutilizables salvo los textos del juego |
| **Arenas** | `src/game/arenaScene.ts`, `arenaArt.ts` | Arte por código por escenario + montaje (obstáculos translúcidos al ocultar personajes, antorchas, estandartes) | Phaser | `buildScenery(scene, arenaId)` |
| **Ajustes y almacenamiento** | `settings.ts`, `profile.ts` | Preferencias, perfil de ranking y estadísticas en `localStorage` con validación/migración (un perfil v0.4 se carga sin pérdida), partida clasificatoria pendiente anti-abandono | Navegador (`profile.ts` es puro) | `sanitizeProfile`/`sanitizeSettings` |
| **Adaptación móvil** | `layout.ts`, `touch*.ts`, `capacitor.config.json`, `android/` | Viewport adaptable, controles táctiles, pausa al minimizar, pantalla completa horizontal en Android | Capacitor | Ver `docs/ANDROID_CAPACITOR.md` |
| **Banco de balance** | `tests/matrix.ts`, `tests/balance.ts` | Matriz N×N reproducible (semillas fijas) con victorias, duración, uso de habilidades, cobertura | `sim/` | `npx tsx tests/matrix.ts 60 normal coliseum --write` |

## Qué NO es reutilizable tal cual
Los textos en español de `config.ts`/escenas, la música (progresiones fijas por tema) y las arenas dibujadas a mano. El resto está separado a propósito.

## Cómo añadir un séptimo luchador (receta)
1. `tools/sprites/specs/<id>.json` (modelo, armas, animaciones) → `python3 -I tools/sprites/bake_char.py <spec> --scale 0.75`.
2. `ClassDef` en `src/sim/config.ts` (+ `FIGHTER_IDS`) y su rama en `src/sim/ai.ts`.
3. `SLOT_ANIM`, `TRAILS`, `CLASS_GLOW` en `atlasSkin.ts`; color en `CLASS_COL`/`HEAD_Y` (`ui.ts`); iconos en `icons.ts`.
4. Sonidos propios en `audio.ts` y rama del evento en `fight.ts` si usa un tipo de evento nuevo.
5. Pruebas: `tests/classes.test.ts`, `tests/roster.test.ts`, `tests/browser/roster.py` y la matriz de balance.
