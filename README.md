# ARENA LEGENDS v0.4

Combate de arena 1 contra 1, local y sin conexión. Guerrero vs Mago, ahora con personajes 3D (KayKit, CC0) convertidos a sprites de 8 direcciones. Se juega con teclado y también con controles táctiles (horizontal). El juego sigue siendo 2D con Phaser 3.

## Jugar
Abrí `ARENA-LEGENDS-v0.4.html` con doble clic en Chrome. No necesita internet.

## Teclado (por defecto, todo remapeable en Configuración)
| Acción | Tecla |
|---|---|
| Moverse / orientarse | Flechas (8 direcciones) |
| Ataque básico (mantener repite) | A |
| Habilidades | S · D · F · Q |
| Definitiva | R |
| Esquiva | Espacio |
| Fijar / soltar objetivo | TAB |
| Confirmar / Pausa o volver | ENTER / ESC |

## Táctil (celular o tablet en horizontal)
- Joystick flotante en la mitad izquierda: el centro queda exactamente donde apoyás el dedo (también pegado al borde) y tocar sin mover no mueve al personaje; el personaje mira hacia donde se mueve (velocidad proporcional al desplazamiento).
- Diagnóstico táctil (Configuración → Diagnóstico táctil, apagado por defecto): muestra dedos, centro y vector del joystick, botones apretados y cancelaciones.
- Botones a la derecha: ataque básico (mantener repite), cuatro habilidades, definitiva y esquiva, con barrido y segundos de recarga. Botón ◎ fija/suelta objetivo y botón II pausa.
- Multitáctil: un dedo mueve y otro ataca a la vez. Los menús se manejan con toques; la lista de Configuración se desliza arrastrando.
- Aparecen solos en pantallas táctiles (o al tocar la pantalla). En Configuración → Controles táctiles: automático / siempre / nunca, distribución (Arco o Compacta), tamaño y opacidad. El teclado sigue funcionando siempre.
- La pantalla se adapta a la proporción del dispositivo (hasta ≈2,4:1) usando las bandas laterales para los controles.

## Modos
Jugar (amistoso), Clasificatoria contra IA (puntos y rangos locales; abandonar o cerrar la página cuenta como derrota), Entrenamiento (no cuenta), Estadísticas, Configuración.

## Perfiles de prueba
Agregando `?profile=nombre` a la dirección se usa un almacenamiento separado (no toca el perfil real).

## Desarrollo
```
npm install
node scripts/build.cjs              # dist/index.html (minificado) y THIRD_PARTY_LICENSES.txt
node scripts/build.cjs --dev        # sin minificar
npx tsc --noEmit -p .
npx tsx --test tests/*.test.ts      # 129 pruebas (ver KNOWN_ISSUES.md)
npx tsx tests/balance.ts 120        # simulación de balance
python3 -I tests/browser/keyboard.py   # también extremes.py, skin.py, ranked.py, touch.py, sprites.py (Playwright + Chrome; sprites.py necesita `node scripts/build.cjs --dev`)
python3 -I tools/sprites/bake_char.py tools/sprites/specs/warrior.json --scale 0.75   # regenerar sprites (docs/SPRITE_PIPELINE.md)
```
Los datos se guardan en el navegador (`localStorage`). Más detalle: DEVELOPMENT_STATE.md, PROJECT_STATUS.md, KNOWN_ISSUES.md, ASSET_LICENSES.md, THIRD_PARTY_LICENSES.txt, CHANGELOG.md, docs/.

## Documentos nuevos en v0.4
`docs/SPRITE_PIPELINE.md` (cómo se generan los sprites y cómo agregar clases), `docs/ANDROID_CAPACITOR.md` (preparación para Google Play, sin publicar), `docs/BALANCE_RESULTS_v0.4.txt`, `docs/V03_VS_V04.md` (autoevaluación), `licenses/`.
