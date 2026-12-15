# ARENA LEGENDS v0.5

Combate de arena 1 contra 1, local y sin conexión, con **seis luchadores** jugables (Guerrero, Mago, Asesino, Arquero, Bárbaro y Pícaro; personajes 3D KayKit, CC0, convertidos a sprites 2D de 8 direcciones) y **tres arenas** (Coliseo Antiguo, Ruinas del Reino, Santuario de Hielo). Se juega con teclado y también con controles táctiles (horizontal). El juego sigue siendo 2D con Phaser 3 + TypeScript.

## Jugar
Abrí `dist/index.html` (o el HTML de la entrega) con doble clic en Chrome. No necesita internet. Pesa ≈18 MB (los atlas de los seis luchadores van incrustados).

## Los seis luchadores (A ataque · S ofensiva · D movilidad · F control · Q defensa · R definitiva · Espacio esquiva)
| Luchador | Vida | Estilo | S · D · F · Q · R |
|---|---|---|---|
| Guerrero | 1700 | Tanque ofensivo | Golpe poderoso · Carga · Impacto aturdidor · Defensa de acero · Furia del campeón |
| Mago | 1000 | Control a distancia | Bola de fuego · Teletransportación · Nova de hielo · Barrera arcana · Tormenta elemental |
| Asesino | 1200 | Daño explosivo | Puñalada letal · Paso sombrío · Golpe incapacitante · Evasión · Danza de las sombras |
| Arquero | 1150 | Precisión y distancia | Flecha perforante · Salto evasivo · Flecha inmovilizadora · Cortina de humo · Lluvia de flechas |
| Bárbaro | 1450 | Poder destructivo (furia acumulable) | Golpe devastador · Salto de guerra · Rugido intimidante · Resistencia salvaje · Frenesí berserker |
| Pícaro | 1200 | Veneno y engaño | Daga tóxica · Retirada astuta · Trampa debilitante · Bomba de humo · Emboscada mortal |

La descripción completa, fortalezas, debilidades y consejos de cada uno están en la pantalla de selección y en `src/sim/config.ts`.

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
npx tsx --test tests/*.test.ts      # 173 pruebas (ver KNOWN_ISSUES.md)
npx tsx tests/matrix.ts 60 normal coliseum --write   # matriz de balance 6×6 (36 combinaciones ordenadas)
npx tsx tests/balance.ts 120        # simulación de balance de v0.4 (Guerrero/Mago)
python3 -I tests/browser/keyboard.py   # también extremes.py, skin.py, ranked.py, touch.py, roster.py, sprites.py (Playwright + Chrome; sprites.py y roster.py aceptan `--dev`)
python3 -I tools/sprites/bake_char.py tools/sprites/specs/warrior.json --scale 0.75   # regenerar sprites (docs/SPRITE_PIPELINE.md)
```
Los datos se guardan en el navegador (`localStorage`). Más detalle: DEVELOPMENT_STATE.md, PROJECT_STATUS.md, KNOWN_ISSUES.md, ASSET_LICENSES.md, THIRD_PARTY_LICENSES.txt, CHANGELOG.md, docs/.

## Sonido (v0.5.2)
Música de menú y de combate con fundidos, efectos reales (impactos, pasos por arena, esquivas) y volúmenes independientes. Créditos y licencias en `ASSET_LICENSES.md`; detalle técnico en `docs/AUDIO.md`. Las pistas de Pixabay no están en el repositorio: viajan sólo dentro del HTML compilado.

## Android
`android/` (Capacitor 7) está generado pero **sin compilar** en este entorno: ver `docs/ANDROID_CAPACITOR.md`.

## Documentos nuevos en v0.5
`docs/BALANCE_RESULTS_v0.5_*.txt` (matriz de balance), `docs/V04_VS_V05.md` (informe y comparación), `docs/ARQUITECTURA_BASE_REUTILIZABLE.md` (módulos reutilizables), `docs/screenshots_v0.5/` (capturas reales), `docs/TEST_RESULTS_v0.5.txt`.

## Documentos de v0.4
`docs/SPRITE_PIPELINE.md` (cómo se generan los sprites y cómo agregar clases), `docs/ANDROID_CAPACITOR.md` (preparación para Google Play, sin publicar), `docs/BALANCE_RESULTS_v0.4.txt`, `docs/V03_VS_V04.md` (autoevaluación), `licenses/`.
