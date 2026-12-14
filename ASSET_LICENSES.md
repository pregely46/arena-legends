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
- **Propio de este proyecto:** código del juego, simulación, IA, interfaz, arena (dibujada por código), retratos hexagonales (marco), insignias, efectos, audio sintetizado, scripts del pipeline (`tools/sprites/*`) y las **imágenes de los sprites resultantes en cuanto composición** (renderizado, recorte, empaquetado).
- **De terceros (CC0):** la forma, textura y animación de los personajes y armas (KayKit). CC0 no exige atribución; se acredita igualmente: *"Kay Lousberg, www.kaylousberg.com"*.
- **No se reclaman derechos exclusivos** sobre los modelos, texturas ni animaciones de KayKit: cualquiera puede obtenerlos del autor con los mismos permisos.

## Modificaciones y procedimiento de conversión
1. Se cargan los GLB del Caballero/Mago, se les pegan las armas en `handslot.r/.l` y se les aplican clips de `Rig_Medium_*` (sin movimiento raíz horizontal, `inPlace`).
2. Cámara ortográfica a 22°, luces propias, fondo transparente; 8 direcciones por animación.
3. Recorte, reducción a 3/4 y empaquetado en atlas WebP. No se editaron texturas ni geometría.
Detalle y comandos: `docs/SPRITE_PIPELINE.md`.

## Recursos distribuidos dentro del HTML
Atlas WebP de los seis luchadores (≈2,3 / 2,5 / 1,5 / 2,2 / 2,1 / 1,5 MB), sus manifiestos y los bustos de retrato (en base64; el HTML pesa ≈18 MB). Avisos de Phaser/eventemitter3 y el aviso de KayKit van al inicio del HTML y en `THIRD_PARTY_LICENSES.txt` (lo genera `scripts/build.cjs`).

## Sin otros recursos
Tipografías: las del sistema. Audio y música: sintetizados con Web Audio (no se usan archivos de terceros). Arenas (Coliseo, Ruinas del Reino, Santuario de Hielo), obstáculos, banderas, antorchas, iconos de las 30 habilidades, flechas, trampas, humo, insignias de rango y partículas: dibujados por código. La música es sintetizada (original); no se usan archivos de audio de terceros.
