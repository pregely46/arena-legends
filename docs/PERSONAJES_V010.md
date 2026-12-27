# Renovación de personajes y muñeco (paquetes 08 y 09) — v0.10

Estado: integrado y publicado SOLO en `beta/`. Respaldo previo: commit `0f624ec` (etiqueta local `respaldo-antes-personajes-v010`) y beta `v0.10.0-beta+0f624ec`.

## Qué es realmente el paquete 08
**Sólo materiales**, no un remodelado. Los 6 GLB y las 14 armas tienen geometría, rig, UV y pesos idénticos a los KayKit originales; lo nuevo son mapas de rugosidad/metal (MR) y normales para los materiales de armadura, tela y armas, más 8 PNG del muñeco de entrenamiento. Por eso la silueta **no cambia**: cambia cómo reflejan el acero y las telas.

## Qué se hizo
- `assets-src/kaykit-al8/` (modelos del pack, CC0 KayKit + materiales propios) y el horneador acepta `ARENA_AL8=1` (usa esos modelos y un entorno de reflejos **sólo en el horneador**; el juego sigue usando atlas WebP, sin 3D en ejecución):
  ```bash
  ARENA_AL8=1 python3 -I tools/sprites/bake_char.py tools/sprites/specs/<id>.json --scale 0.75 --quality 80 --body --layers all --layer-quality 68 --layer-alpha 80 --out assets/sprites
  ```
  (los retratos aprobados no se regeneran; las claves de los manifiestos quedan iguales).
- Rehorneados: **Guerrero, Mago, Asesino, Arquero y Pícaro** (cuerpo + todas sus capas). Los manifiestos se cotejaron con `comparar_manifiestos.py`: 31 manifiestos, 0 discrepancias (anclas, direcciones, duraciones, fotograma de impacto, puntas de arma). Mismo peso total de sprites (19 MB).
- **Bárbaro: se mantiene el atlas anterior.** Con el material nuevo la tela clara sube de brillo y el shader de equipo (`TEAM_BANDS`) la tiñe de azul en el torso (manchas), y el pelaje queda lavado. Se probó re-medir la banda del shader (V≥0,90, sat≤0,22): mejoró la mancha pero el resultado seguía peor que el original, así que se descartó.
- **Muñeco de entrenamiento:** `tools/assets/prepare_dummy.py` empaqueta las 8 vistas en `assets/dummy/dummy.webp` (17 KB) + `dummy.json`; `src/game/dummyArt.ts`/`combatArt.ts` lo cargan sólo en entrenamiento; `FighterView.drawDummyArt` lo dibuja conservando destello de golpe, balanceo, barra y rótulo. Vida, hitbox, daño y comportamiento no se tocaron; el muñeco procedural queda de respaldo.

## Veredicto honesto (comparación en combate real, 16:9, escala normal)
| Luchador | Mejora percibida |
|---|---|
| Guerrero | **Clara**: acero con más contraste y brillo especular, aspecto metálico |
| Pícaro / Arquero / Asesino | Leve (más volumen y brillo en cuero y metal) |
| Mago | Casi nula |
| Bárbaro | Sin cambio (se conservó el anterior, ver arriba) |

Es una mejora de **materiales** y sólo claramente visible en el Guerrero. No es el salto de calidad que muestran las hojas de referencia del paquete 09.

## Paquete 09 (hojas de diseño): evaluación
Las 6 hojas son **referencias** (frente/costado/espalda/equipo), no modelos ni sprites. Reproducirlas exige modelar y riggear mallas nuevas (yelmo detallado, capa bordada, escudo con flor de lis…), con el rig KayKit de 23 huesos y `handslot.l/r`.
- Se instaló `bpy` (Blender como módulo de Python, gratuito) y se hizo **un experimento acotado con el Guerrero** (`tools/assets/p9_experimento_guerrero.py`): hombreras, rodilleras, brazales, gorjal, cinturón dorado, gema y cresta, esqueletizadas a los huesos existentes, exportadas a GLB, horneadas y probadas en 8 direcciones (`docs/screenshots_v0.10d/p9_experimento_guerrero_*.jpg`). Las piezas siguen al esqueleto en idle y ataque.
- Resultado: en la hoja de 8 direcciones se nota, pero **a escala de combate casi no se aprecia** y son formas primitivas (elipsoides y toros), no un modelado escultórico como el de la referencia. **Se descartó del juego** para no presentar como remodelación algo que no lo es.
- Para llegar al nivel de las referencias hace falta modelado manual de calidad (Blender u otra herramienta con un artista 3D, o un generador de mallas que entregue GLB con el rig KayKit y las piezas modulares). Con las herramientas gratuitas de esta sesión no es alcanzable; el paquete 08 queda como paso intermedio.

## Restauración
`git checkout 0f624ec -- assets/sprites` devuelve los atlas anteriores; para el muñeco procedural basta con quitar `assets/dummy` (hay respaldo en código).

## Verificado / no verificado
Verificado: comparación en combate real (6 clases, idle y ataque), manifiestos, muñeco en entrenamiento (capturas), pruebas (ver CHANGELOG). **No verificado:** teléfonos reales, GPU, jugadores humanos; FPS sólo comparables antes/después en render por software.
