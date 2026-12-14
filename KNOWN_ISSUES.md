# KNOWN_ISSUES — ARENA LEGENDS v0.4

## Sin verificar (no hay GPU, ni dispositivos reales, ni parlantes en el entorno de desarrollo)
- **FPS reales y memoria de GPU:** se midió sólo CPU en Chrome con WebGL por software. No se afirma 60 FPS. Las texturas de los dos personajes suman ≈64 MB (calculado, no medido en un teléfono). Si un móvil modesto falla: regenerar con `--scale 0.5` (≈28 MB).
- **Táctil en celular real:** probado con toques simulados por CDP en Chrome de escritorio (45 comprobaciones, incluyendo borde de pantalla, cancelaciones y multitáctil). No se probó tamaño real de dedos, latencia, gestos del sistema, notch ni teclado virtual.
- **Sonido y música:** no se pueden escuchar aquí. El audio es el de v0.3 (sintetizado); no se agregó música nueva.
- **Capacitor / Google Play:** sólo guía (`docs/ANDROID_CAPACITOR.md`). No se creó el proyecto Android.
- **Script de Blender (`tools/sprites/blender_bake.py`):** no ejecutado (Blender no instalado). Es un punto de partida.
- **Balance con personas:** sólo IA contra IA (`docs/BALANCE_RESULTS_v0.4.txt`).
- Navegadores distintos de Chrome, Safari/iOS, pantalla completa, teclado físico real.

## Arte
- El Caballero es mayormente gris (colores originales de KayKit). Se reutilizan algunas poses (barrera del Mago = pose de bloqueo).
- Sólo el Guerrero y el Mago tienen sprites; Asesino/Arquero/Bárbaro están preparados en el pipeline pero no existen en el juego.
- La arena conserva la geometría y la estructura de v0.3: sólo cambió el suelo. No hay multitud animada, arcos ni columnas nuevas.
- La caída del Guerrero al morir puede terminar cerca del borde superior de la arena, debajo de la barra de vida.
- Con FPS bajos (software), 12 cuadros de carrera a ≈15 fps no se aprecian con fluidez: no se pudo juzgar el "pie que patina" a velocidad real.

## Interfaz
- HUD, selección, estadísticas y ajustes siguen el diseño de v0.3 con retratos nuevos; **no hay un rediseño nuevo** de esas pantallas (sí del menú principal: vista previa con modelos 3D).
- Los menús no tienen música. El remapeo de teclas requiere teclado físico.

## Balance
- Guerrero espejo normal/difícil ≈33 s (< 40 s de referencia). Guerrero vs Mago fácil: el Guerrero gana 31 % contra 8 % de v0.3, pero el Mago fácil sigue dominando al Guerrero difícil en juego cruzado ("Guerrero normal vs Mago difícil" 35 %).
- Mago contra Mago: IA difícil vs normal 66 %.

## Producto
- El ranking es local y editable desde el almacenamiento del navegador (sin anti-trampa, a propósito). Los datos viven en `localStorage`.
- El HTML pesa ≈8,3 MB (los atlas WebP van en base64).

## Pruebas ejecutadas (compilación final del 2026-12-14)
- `npx tsc --noEmit`: sin errores.
- `npx tsx --test tests/*.test.ts`: 129/129.
- Navegador (Chrome real, WebGL por software): keyboard 30/30, extremes 24/24, skin 11/11, ranked 23/23, touch 45/45 sobre la compilación de producción; sprites 52/52 sobre la compilación de desarrollo (`__ATLAS`).
- **Automatizado vs. requiere una persona:** todo lo anterior es automático. Requiere una persona: sensación de manejo, fluidez de animaciones, audio, táctil en celular real, diseño visual, balance humano.
