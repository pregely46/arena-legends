# ASSET_LICENSES — ARENA LEGENDS v0.5

Desde v0.4 **sí se usan recursos de terceros**: los modelos 3D y animaciones de KayKit (CC0). Lo que viaja en el juego son **sprites renderizados por este proyecto** a partir de esos modelos; los modelos 3D originales NO están dentro del HTML (sólo en la carpeta de desarrollo `assets-src/`).

| Recurso | Autor / procedencia | Licencia | Dónde se usa |
|---|---|---|---|
| **KayKit – Adventurers Character Pack 2.0 (FREE)**: modelos Knight, Mage y (v0.5) **Rogue_Hooded, Ranger, Barbarian y Rogue**; armas `sword_1handed`, `shield_badge`, `staff`, `spellbook_closed` y (v0.5) `dagger`, `bow_withString`, `axe_2handed`, `smokebomb`; y sus texturas | Kay Lousberg, https://www.kaylousberg.com (paquete descargado por el usuario: `KayKit_Adventurers_2.0_FREE.zip`) | **CC0 1.0** (dominio público). Texto en `licenses/KayKit_Adventurers_2.0_License.txt` | Fuente de los sprites de los seis luchadores (`assets/sprites/*`). Asesino y Pícaro usan modelos distintos (Rogue_Hooded / Rogue); el Asesino se tiñe de púrpura con un cambio de matiz aplicado sólo al renderizar (el GLB no se modifica) |
| **KayKit – Character Animations 1.1**: clips de `Rig_Medium_General/MovementBasic/MovementAdvanced/CombatMelee/CombatRanged/Simulation` | Kay Lousberg | **CC0 1.0**. `licenses/KayKit_Character_Animations_1.1_License.txt` | Poses de los sprites |
| **Benchmoth Free Sprite Pack** (`benchmoth-free-sprite-pack.zip`) | Benchmoth. Sus sprites son renders de modelos CC0 de Quaternius, Kay Lousberg y Kenney | **CC0 1.0**. `licenses/Benchmoth_Free_Sprite_Pack_LICENSE.txt` | **No se usa en el juego.** Se revisó como referencia/plan B y se conserva su licencia junto a los originales (`assets-src/benchmoth/`) |
| Phaser 3.90.0 y eventemitter3 5.0.4 (dentro del HTML) | https://phaser.io | MIT | Motor del juego |
| three.js r170 (sólo herramienta de desarrollo, **no se distribuye en el juego**) | https://threejs.org | MIT | `tools/sprites/` para convertir modelos 3D en sprites |
| esbuild, TypeScript, Playwright, Pillow | npm / PyPI | MIT / Apache-2.0 / HPND | Sólo compilación y pruebas |
| Capacitor 7 (`@capacitor/core`, `/cli`, `/android`) (v0.5) | https://capacitorjs.com | MIT | Empaquetado Android (`android/`, `capacitor.config.json`); `@capacitor/core` sólo viaja dentro de una APK, no en el HTML del juego |

## Qué es propio y qué es de terceros
- **Propio de este proyecto:** código del juego, simulación, IA, interfaz, arena (dibujada por código), retratos hexagonales (marco), insignias, efectos, audio sintetizado (base y respaldo), scripts del pipeline (`tools/sprites/*`) y las **imágenes de los sprites resultantes en cuanto composición** (renderizado, recorte, empaquetado).
- **De terceros (CC0):** la forma, textura y animación de los personajes y armas (KayKit). CC0 no exige atribución; se acredita igualmente: *"Kay Lousberg, www.kaylousberg.com"*.
- **No se reclaman derechos exclusivos** sobre los modelos, texturas ni animaciones de KayKit: cualquiera puede obtenerlos del autor con los mismos permisos.

## Modificaciones y procedimiento de conversión
1. Se cargan los GLB del Caballero/Mago, se les pegan las armas en `handslot.r/.l` y se les aplican clips de `Rig_Medium_*` (sin movimiento raíz horizontal, `inPlace`).
2. Cámara ortográfica a 22°, luces propias, fondo transparente; 8 direcciones por animación.
3. Recorte, reducción a 3/4 y empaquetado en atlas WebP. No se editaron texturas ni geometría.
Detalle y comandos: `docs/SPRITE_PIPELINE.md`.

## v0.7 — Apariencias, armas y equipamiento de la tienda
Todo el arte nuevo (capas de capa, carcaj, hacha, espada de dos manos, varita, ballesta, escudo redondo, libro abierto, etc., y la capa del Caballero montada en el Bárbaro) **deriva de los mismos modelos KayKit (CC0)** ya registrados arriba, renderizados por este proyecto con `tools/sprites/bake_char.py` (`assets/sprites/<clase>/layers/*`). Las variantes de color son recoloreos aplicados al dibujar (no hay arte nuevo). **No se incorporó ningún recurso de juegos comerciales, de pago ni de licencia dudosa;** no se descargó ni compró nada. Los avatares, marcos, anillos y efectos de celebración nuevos se dibujan por código (propios). Auditoría: `docs/AUDITORIA_KAYKIT_V07.md`.

## Recursos distribuidos dentro del HTML
Atlas WebP de los seis luchadores (cuerpo + capas de apariencias/armas/equipamiento desde v0.7), sus manifiestos y los bustos de retrato, más (v0.5.2) 67 efectos WAV y 2 pistas MP3 (todo en base64; el HTML pesa ≈33 MB desde v0.7: ver `docs/V06_VS_V07.md`). Avisos de Phaser/eventemitter3 y el aviso de KayKit van al inicio del HTML y en `THIRD_PARTY_LICENSES.txt` (lo genera `scripts/build.cjs`).

## Audio de terceros (v0.5.2)
| Recurso | Autor / procedencia | Licencia | Dónde está | Uso |
|---|---|---|---|---|
| *Impact Sounds* 1.0 | Kenney (www.kenney.nl) | **CC0** | `assets/audio/sfx/*.wav` (versionado, recortado y normalizado) + `licenses/KENNEY_IMPACT_SOUNDS_LICENSE.txt` | impactos, pisadas (piedra y nieve), vidrio |
| *RPG Audio* 1.0 | Kenney (www.kenney.nl) | **CC0** | ídem + `licenses/KENNEY_RPG_AUDIO_LICENSE.txt` | pisadas, cuchillo, tela, crujidos, pestillos |
| *Fantasy Medieval Epic Music* (Pixabay, id 239599) | **deuslower** (Pixabay) | Pixabay Content License | sólo dentro del HTML (en el repo: **no**) | música de menú y selección |
| *Medieval Adventure Cinematic Epic Trailer* (Pixabay, id 330387) | **VasilyatSevich** (Pixabay) | Pixabay Content License | sólo dentro del HTML | música de combate |
| *Armor Impact From Sword* (Pixabay, id 393843) | **Dragon Studio** (Pixabay) | Pixabay Content License | sólo dentro del HTML | impacto de arma contra armadura (3 variantes de tono) |

- Los títulos y autores salen de los nombres de los archivos descargados de Pixabay; el usuario los eligió y los entregó. Conviene confirmarlos en la página de cada pista antes de cualquier publicación comercial.
- **Pixabay:** la licencia permite usar el contenido gratis (también comercial) dentro de un proyecto propio, sin atribución obligatoria, pero **prohíbe redistribuirlo o venderlo como recurso independiente**. Por eso los MP3/WAV de Pixabay **no se versionan** (`assets-src/audio-private/` está en `.gitignore`) y sólo viajan transformados (recortados, normalizados, recomprimidos a MP3 96 kbps / WAV 32 kHz) dentro del HTML del juego. Al estar incrustados, quien descargue el HTML podría extraerlos: se considera uso dentro del producto, pero no hay protección técnica. Resumen y límites: `licenses/PIXABAY_CONTENT_LICENSE_NOTE.md`.
- Un checkout público del repo compila igual **sin** esas cuatro pistas (la música de combate pasa a ser la sintetizada y el impacto de armadura se sustituye por muestras Kenney).
- Procedimiento reproducible: `tools/audio/prepare_audio.py` (ffmpeg). Detalle y mapeo sonido→muestra: `docs/AUDIO.md`.

## Piloto de música de combate (v0.10.1-piloto) — CANDIDATA, procedencia por confirmar
| Recurso | Autor / procedencia | Licencia | Dónde está | Uso |
|---|---|---|---|---|
| `ARENA_LEGENDS_MUSICA_COLISEO_1.mp3` / `_2.wav` (misma pista, 25,6 s, 75 BPM) | **Adjunto de Mauro (dueño), generada fuera de este entorno; se declaró «composición original». Autoría y licencia NO verificadas por Claude** | **Por confirmar** | **No versionada.** Fuente en `assets-src/audio-private/pilot/` (ignorada por git); copia de bucle FLAC sólo dentro de `dist-piloto/` (compilación `--pilot`) | candidata a música de combate del Coliseo, sólo para escuchar y probar |

- **No entra a `dist/`, `dist-pwa/` ni a Pages.** Antes de cualquier publicación: confirmar origen y licencia/distribución y que Mauro la apruebe. Procedimiento: `tools/audio/preparar_pista_piloto.py`; detalle en `docs/PILOTO_MUSICA_COMBATE.md`.
- Los sonidos nuevos del piloto (armas, flechas, reacciones de voz) son **sintetizados en el motor** (ruido filtrado, tonos y formantes) y reutilizan las muestras CC0 ya registradas (Kenney); no hay recursos nuevos de terceros.

## v0.10 — derivados (sin recursos nuevos de terceros)
| Recurso | Procedencia | Licencia | Dónde |
|---|---|---|---|
| Muestras `drum_*`, `gong_0`, `whoosh_*`, `fire_*`, `frost_*`, `arcane_*`, `tap_*`, `seal_0`, `coin_0`, `fanfare_0`, `lament_0`, `chime_0` | **derivadas** por `tools/audio/derive_v010.py` (numpy + ffmpeg, semilla fija) de las muestras Kenney CC0 ya incluidas + ruido filtrado propio | CC0 (origen) / propio | `assets/audio/sfx/` |
| Renders de luchador `assets/heroes/*.webp` | modelos KayKit (CC0, ya registrados) renderizados por el pipeline propio (`tools/sprites/extract_heroes.py`) | CC0 / propio | `assets/heroes/` |
| Fondo de lobby `assets/ui/bg/bg_lobby.webp` (1720×720, WebP q85 recomprimido del PNG fuente) | arte original generado con ChatGPT ImageGen el 2026-12-26 a partir de la dirección artística original aprobada por el dueño (piloto de la metodología de arte externo; sin recursos de juegos ajenos) | uso según los términos aplicables de la herramienta; no se garantiza exclusividad; el PNG fuente NO se versiona | `assets/ui/bg/` |
| Fondo «coliseo» y brasas | dibujo propio por código (`src/game/hallArt.ts`) | propio | sólo en el código |
No se descargó nada nuevo en v0.10. Las imágenes de referencia del paquete de rediseño **no** forman parte del juego ni del repositorio.

## Sin otros recursos
Tipografías: las del sistema. Efectos y música sintetizados con Web Audio: propios (respaldo y capa base). Arenas (Coliseo, Ruinas del Reino, Santuario de Hielo), obstáculos, banderas, antorchas, iconos de las 30 habilidades, flechas, trampas, humo, insignias de rango y partículas: dibujados por código.
| Packs gráficos 01–05 (`assets/ui/bg/*`, `assets/ui/icons`, `assets/ui/ranks`, `assets/ui/portraits`, `assets/heroes/art`, `assets/shop`): fondos, 37 íconos de habilidad, insignias de rango, retratos, 6 héroes, 24 apariencias y 57 objetos de tienda | arte original generado con ChatGPT ImageGen (entregados por el dueño el 2026-12-26/27) a partir de la dirección artística propia; WebP optimizados con `tools/assets/prepare_art.py`; los PNG fuente no se versionan. Sin elementos de marcas ni personajes de terceros; sin garantía de exclusividad. |
| Packs 06 y 07 (`assets/arenas/*`, `assets/fx/*`, `assets/ui/combat/*`): bases y piezas de las 3 arenas, atlas de 12 efectos y marcos de HUD | arte original generado con ChatGPT ImageGen a partir de la dirección artística aprobada por el dueño; convertido a WebP con `tools/assets/prepare_combat_art.py`; los PNG fuente no se versionan. Sin elementos de marcas ni personajes de terceros; sin garantía de exclusividad (entregados por el dueño el 2026-12-27). |
| Paquete 08 (`assets-src/kaykit-al8/`, `assets/dummy/*`, atlas rehorneados de `assets/sprites/*`): mapas de rugosidad/metal y normales para los 6 modelos y 14 armas, 8 vistas del muñeco de entrenamiento | modelos KayKit (CC0, Kay Lousberg) con materiales y muñeco originales generados con ChatGPT/Blender a partir de la dirección artística propia; licencias KayKit en `licenses/`. Sin elementos de marcas ni personajes de terceros; sin garantía de exclusividad (entregado por el dueño el 2026-12-27). |
| Paquete 09 (hojas de diseño de los 6 personajes): **sólo referencia**, no se incluye en el juego ni se versiona | arte original generado con ChatGPT; no forma parte del build | — |

## v0.10.1 — ambiente sonoro por arena
Sintetizado en tiempo de ejecución (ruido filtrado en `src/game/audio.ts`). **No incorpora archivos de audio, muestras ni recursos de terceros**; sin atribución ni licencia que registrar. Detalle: `docs/AUDIO_V0101.md`.
