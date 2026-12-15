# Audio de ARENA LEGENDS (v0.5.2)

> Todo lo de este documento se verificó con contadores, estados y valores de ganancia en Chrome (`tests/browser/audio.py`). **Nadie escuchó el resultado**: el balance de volúmenes, la elección de muestras (hecha por nombre y duración) y cómo suena en un iPhone real están sin evaluar.

## Qué suena
| Escena | Música | Notas |
|---|---|---|
| Menú, selección, ajustes, estadísticas | *Fantasy Medieval Epic Music* | una sola pista continua entre estas escenas |
| Combate (todas las arenas, también entrenamiento) | *Medieval Adventure Cinematic Epic Trailer* | arranca desde el principio en cada partida; ≈85 % del nivel del menú |
| Resultados | silencio durante el jingle de victoria/derrota y, a los 2,8 s, vuelve la música de menú con fundido | |
Transiciones: fundido cruzado (constante de tiempo 0,4–0,5 s ≈ 1,5 s completos) entre pistas; al terminar la partida la música de combate se apaga con fundido.

## Qué sigue sintetizado
Los sonidos de habilidades mágicas, rugidos, explosiones, UI, victoria/derrota, etc. (≈ 90 sonidos de v0.3–v0.5). Las muestras reales se **superponen** a los sonidos físicos (impactos, pasos, esquivas, filos, trampas) según `src/game/audioPlan.ts` (`LAYERS`): cada capa define grupos de muestras, volumen, rango de tono, cuánta síntesis se conserva debajo y cuánto baja la música (ducking).

## Sincronía
Los sonidos ya se disparaban desde los eventos de la simulación (golpe, esquiva, salto, trampa…), cuyo instante coincide con el cuadro de impacto de la animación (v0.4). Novedad: **los pasos** suenan en los apoyos reales de la animación de carrera (dos por ciclo; `AtlasSkin.footsteps`) y no con un temporizador aparte; el tipo de pisada depende de la arena (Coliseo = tierra `stepR`, Ruinas = piedra `stepC`, Santuario = nieve `stepS`). Las muestras son WAV (sin retardo de codificador) para no retrasar los impactos en Safari.
Limitación: los dos instantes de apoyo por ciclo se asumieron en el cuadro 0 y la mitad del ciclo; no se midió contra los pies del sprite (error esperado < 1/12 de ciclo).

## Variación
Por cada reproducción: variante distinta de la anterior dentro del grupo (2–5 por grupo), tono aleatorio dentro de un rango por sonido, volumen ±10 %, y la síntesis subyacente ya variaba (ruido). El impacto de armadura tiene 3 variantes de tono (≈ −2, 0 y +1,5 semitonos).

## Que la música no tape los efectos
- Música a nivel de pista normalizado a ≈ −21 LUFS, bus de música a 0,5 × el volumen elegido (igual que antes), pista de combate ×0,85.
- Un ecualizador suave (−2,5 dB a 3 kHz) deja espacio a los golpes.
- *Ducking*: los impactos fuertes bajan la música 8–40 % durante ≈ 0,2 s y vuelve en ≈ 0,6 s.
- Volúmenes **independientes** (Configuración): general, efectos y música; se probó que cada uno actúa sobre su bus.

## Carga y memoria (iPhone)
- Los datos de audio viajan **dentro del HTML** (base64, +≈ 7,7 MB; el HTML pesa ≈ 25,4 MB), pero **no se procesa nada antes de mostrar el menú**: tras el primer toque se crea la pista de menú (streaming por `<audio>`, sin decodificar los 3 min completos a memoria) y se decodifican en tandas los 67 efectos (≈ 1,7 MB WAV). La pista de combate se crea con el primer toque también pero **en silencio** (play+pausa): iOS sólo permite iniciar un `<audio>` dentro de un gesto, así que se "activa" ahí para poder arrancar al comenzar la partida.
- La música usa `MediaElementAudioSourceNode` para tener volumen propio (iOS ignora `audio.volume`). Si falla (error del elemento, MP3 no soportado, excepción), la música de combate vuelve a ser la sintetizada y el menú queda en silencio; los efectos siguen funcionando.
- Al volver de segundo plano o tras una interrupción (`AudioContext` en `interrupted`), se reanuda con el siguiente toque o al hacerse visible la página.

## Procesamiento (reproducible)
`python3 -I tools/audio/prepare_audio.py --pixabay DIR --kenney-impact zip --kenney-rpg zip` (ffmpeg):
- Música: normalización `loudnorm` −21 LUFS, fundido de entrada 0,8 s y de salida 3,5 s (el bucle no corta en seco), MP3 96 kbps estéreo 44,1 kHz, sin etiquetas (≈ 2,3 MB y 1,9 MB).
- Efectos: recorte del silencio inicial, máx. 0,9–1,2 s, mono 32 kHz 16 bits, pico a −3 dBFS (≈ 1,7 MB entre los 67).
- Sin pérdida perceptible *esperada* a esas tasas; no se hizo prueba de escucha.

## Licencias y qué está (y qué no) en el repositorio público
Ver `ASSET_LICENSES.md` y `licenses/PIXABAY_CONTENT_LICENSE_NOTE.md`. Resumen: Kenney (CC0) sí está versionado; los tres archivos de Pixabay **no** (`assets-src/audio-private/`, en `.gitignore`) y sólo viajan transformados dentro del HTML compilado.
**Para reconstruir con música** hay que tener `assets-src/audio-private/` (se genera con el script anterior a partir de los MP3 originales). Sin esa carpeta el juego compila igual con la música sintetizada de combate.

## Pruebas
- `tests/audioPlan.test.ts` (11): consistencia del mapa de capas, grupos existentes, variantes, parámetros, compatibilidad Safari en el código, formato de los WAV.
- `tests/browser/audio.py` (20, producción): nada antes del gesto, pista de menú sonando, pista de combate activada en silencio, 67 muestras decodificadas, fundido cruzado menú→combate→menú, ducking, pasos sincronizados, volúmenes independientes, consola limpia.
- WebKit (Linux, sin dispositivo de audio ni decodificador MP3): el juego arranca y **no se cuelga**; el audio real **no** se pudo probar ahí (hallazgo: cargar un MP3 sin decodificador colgaba ese WebKit → ahora se detecta con `canPlayType` y se usa el respaldo).
