# Pipeline de sprites (v0.4): modelo 3D → animación → 8 direcciones → atlas → Phaser

El juego sigue siendo **2D con Phaser 3**. Three.js se usa **sólo como herramienta de generación** (no se incluye en el juego): convierte modelos 3D con animaciones en sprites planos.

```
assets-src/kaykit/         originales (GLB/glTF, texturas, animaciones, licencias)   → NO viajan en el HTML
   │  tools/sprites/bake.html + bakelib.py   (three.js r170 dentro de Chrome sin cabeza, WebGL por software)
   ▼
tools/sprites/bake_char.py  <especificación JSON>      → renderiza cada animación × 8 direcciones × N cuadros
   │  recorta cada cuadro a su contenido, empaqueta en atlas ≤2048 px (WebP) y escribe manifest.json
   ▼
assets/sprites/<clase>/{atlas_0.webp, atlas_1.webp, manifest.json, portrait.webp}
   │  scripts/build.cjs los inserta en base64 dentro de dist/index.html (define __SPRITE_PACKS__)
   ▼
src/game/spritePacks.ts (carga + registro de cuadros) → src/game/atlasSkin.ts (AtlasSkin: 8 direcciones, sincronía con la simulación)
```

## Regenerar los sprites
```
npm install                     # three.js (sólo herramienta de desarrollo)
python3 -I tools/sprites/bake_char.py tools/sprites/specs/warrior.json --scale 0.75
python3 -I tools/sprites/bake_char.py tools/sprites/specs/mage.json    --scale 0.75
python3 -I tools/sprites/bake_char.py tools/sprites/specs/warrior.json --portrait   # busto para el HUD y la selección
python3 -I tools/sprites/make_demo_gif.py /ruta/de/salida                            # GIFs de demostración
node scripts/build.cjs                                                               # vuelve a incrustarlos en el HTML
```
Requisitos: Python 3 con Pillow y Playwright, Google Chrome (`/usr/bin/google-chrome`; en Mac cambiar la ruta en `tools/sprites/bakelib.py`), Node.
`--scale 0.75` deja los atlas a 3/4 del tamaño renderizado (celda 224 → 168 px): 32 MB de textura por personaje. `--scale 0.5` baja a ≈14 MB (para móviles modestos; se ve más blando) y `--scale 1` sube a ≈57 MB.

## Parámetros de render (en `specs/*.json` → `render`)
Cámara **ortográfica**, elevación **22°** (se compararon 14°, 22° y 30°: 14° aplasta el cuerpo, 30° parece "ficha vista desde arriba"), 56 px por unidad del mundo, celda 224 px, supersampling 2×, fondo transparente, luz hemisférica + principal + relleno frío + contraluz, sombras no horneadas (el juego dibuja una elipse de sombra). La rotación del modelo para cada dirección es `atan2(cos a, sin a)` con ángulos de pantalla N=−π/2 … S=+π/2 (0 = este); el sur mira a la cámara.

## Esqueleto y animaciones: verificado, no supuesto
- Knight, Mage, Rogue, Rogue_Hooded, Barbarian y Ranger tienen los mismos 23 huesos (mismos nombres, **distinto orden**: se resuelven por nombre).
- Los 71 clips de `Rig_Medium_*.glb` animan los 23 huesos (se verificó leyendo los GLB). Se aplican al modelo por nombre de hueso; three.js quita los puntos de los nombres (`handslot.r` → `handslotr`), por eso se indexa también `userData.name`.
- **Movimiento raíz:** en los clips de `root`/`hips` se fijan X/Z al valor de reposo (`inPlace`) para que el desplazamiento lo decida sólo la simulación (sin doble desplazamiento).
- Armas: se anclan a `handslot.r` / `handslot.l`; la punta del arma se calcula como el vértice más lejano del agarre y se guarda por cuadro (`manifest.tips`) para estelas y efectos.
- Se revisó con hojas de contacto cada animación candidata en ambos modelos antes de elegir (ver el mapeo en `specs/*.json`).

## Sincronía animación ↔ simulación (AtlasSkin)
Separados: **animación** (sólo visual), **movimiento real** (simulación), **hitbox/daño** (simulación) y **recarga** (simulación).
- Durante la preparación (`castSlot` + `castProgress`) los cuadros 0…`hitFrame` se reparten según el progreso real: el cuadro de impacto aparece justo cuando la simulación resuelve el golpe. Después, `triggerAction(slot, dur)` reproduce la recuperación desde `hitFrame+1` hasta el último cuadro en `dur` segundos.
- Prioridad: muerte > victoria > aturdido (corta cualquier ataque) > esquiva / carga > lanzamiento > recuperación > guardia > golpe recibido > correr / reposo. Muerte mantiene el último cuadro.
- Dirección: quieto o actuando, la que fija la simulación (`face`); corriendo sin actuar, hacia donde se mueve (nunca corre de espaldas con puntería libre). Histéresis de 28° para no parpadear entre direcciones.
- Anclaje: el origen de cada cuadro recortado se calcula para que los pies queden exactamente en (x, y) de la simulación.

## Agregar una clase nueva (Asesino, Arquero, Bárbaro…)
1. Copiar `specs/warrior.json` a `specs/<clase>.json` y cambiar `model` (`characters/Rogue.glb`, `Rogue_Hooded.glb`, `Ranger.glb`, `Barbarian.glb`), `attach` (armas de `assets-src/kaykit/weapons/`) y la lista `anims` (clips de `animations/`).
2. `python3 -I tools/sprites/bake_char.py tools/sprites/specs/<clase>.json --scale 0.75` y `--portrait`.
3. Añadir `SLOT_ANIM.<clase>` en `src/game/atlasSkin.ts` (qué animación usa cada habilidad) y la clase en `src/sim/config.ts`. 
   **v0.5:** así se agregaron Asesino (`Rogue`, tinte violeta), Pícaro (`Rogue_Hooded`, tinte verde), Arquero (`Ranger`) y Bárbaro (`Barbarian`), horneados de a uno con `--scale 0.75 --quality 80`. `bake.html` admite un tinte de rango de matiz por spec para distinguir modelos que comparten base. Además hay que registrar la clase en `src/game/spritePacks.ts` (carga a demanda), íconos (`icons.ts`), estela (`TRAILS`) y sonidos. Ver `docs/ARQUITECTURA_BASE_REUTILIZABLE.md`.

## Blender (alternativa para la Mac del usuario)
`tools/sprites/blender_bake.py` hace el mismo render con Blender. **No se probó** (en el entorno de desarrollo no había Blender); es un punto de partida, no un recurso verificado.

## Limitaciones conocidas
- Renderizado con WebGL por software (SwiftShader): sin sombras ni oclusión ambiental; la iluminación es simple.
- El Caballero queda mayormente gris metálico con capa roja (así son los colores de KayKit); no se retocaron las texturas.
- Algunas animaciones se reutilizan (la barrera del Mago usa la pose de bloqueo; el teletransporte, la de levantar el bastón).

## v0.7 — Cuerpo + capas (apariencias y equipamiento)
Desde v0.7 cada clase se hornea en **dos tipos de atlas**: el **cuerpo** (con casco/gorro/capucha/máscara, **sin** capa, carcaj ni armas; `manifest.json` lleva `"layered": true`) y varias **capas** pequeñas (`layers/<id>/{manifest.json, atlas_0.webp, portrait.webp}`): capa, carcaj, arma principal, mano secundaria. Comparten celda, ancla, escala y las 8 direcciones del cuerpo; para que traigan sólo los píxeles visibles, el cuerpo se renderiza como oclusor de profundidad sin color al hornear cada capa. Detalle y razones: `docs/AUDITORIA_KAYKIT_V07.md`.
Las specs (`tools/sprites/specs/<clase>.json`) ganaron `parts` (piezas del cuerpo), `attach[].id` y `layers { id: { slot, order, back, parts | attach | extra, tintPieces } }` (`extra` permite piezas de otro modelo, p. ej. la capa del Caballero en el Bárbaro).
```bash
python3 -I tools/sprites/bake_char.py tools/sprites/specs/<clase>.json --scale 0.75 --quality 80 --body                # sólo el cuerpo
python3 -I tools/sprites/bake_char.py tools/sprites/specs/<clase>.json --scale 0.75 --layer-quality 68 --layer-alpha 80 --layers all   # todas las capas (o --layers cape.red,main.axe)
python3 -I tools/sprites/bake_char.py tools/sprites/specs/<clase>.json --portrait                                       # busto del cuerpo y recortes de capas
```
Las **variantes de color no necesitan atlas**: son recoloreos por GPU (`TINTS` en `src/shop/looks.ts`, shader en `src/game/teams.ts`). Una apariencia nueva de color = una entrada de datos. Una variante de **forma** (otra arma o escudo) = una capa nueva en la spec + su entrada en el catálogo. Un horneado completo de las seis clases tarda ≈7,5 min. `scripts/build.cjs` incrusta las capas por paquete.
