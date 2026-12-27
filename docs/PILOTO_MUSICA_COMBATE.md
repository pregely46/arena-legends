# Piloto de música, animación y sonido de combate (v0.10.1-piloto)

**Estado:** candidato para ESCUCHAR y JUGAR, **no publicado** (ni raíz ni beta pública). Commit de partida: `5845491` (rama `claude/arena-legends-v0.8-online`).
**Alcance de esta primera entrega:** Guerrero y Arquero (Cazador), Coliseo. Los otros cuatro luchadores esperan el veredicto de una persona (ver §8).

## 1. Cómo se abre
Compilación **aislada** (nunca la de `dist/`, `dist-pwa/` ni Pages):

```bash
python3 -I tools/audio/preparar_pista_piloto.py      # copia de bucle de la pista (una vez; necesita assets-src/audio-private/pilot/*fuente.wav)
node scripts/build.cjs --pilot                       # → dist-piloto/index.html (un solo archivo, ≈46 MB; v0.10.1-piloto+<commit>)
```
Abrí `dist-piloto/index.html` (o servilo por HTTP para probar en el celular). Aparece el **selector temporal** «ORIGINAL / PILOTO» → **COMBATIR** inicia siempre Guerrero (vos) contra Arquero (IA), Coliseo, dificultad normal. La etiqueta «Modo … · CAMBIAR» (abajo a la izquierda) vuelve al selector en cualquier momento (también tras ganar/perder). Parámetros de prueba: `?pilot=original|piloto&scene=fight&p=warrior&r=archer&arena=coliseum&debug=1&pseed=N`.
Sólo esta compilación lleva `__PILOT__`; la pista candidata **no viaja** en ninguna otra (verificado: 0 apariciones en `dist/`).

## 2. Qué NO cambia (verificado)
Daño, alcance, ventanas de lanzamiento/recuperación, velocidad de proyectiles, colisiones, reglas, IA, red, cuentas, economía y datos del jugador. Todo el piloto es **presentación** que se engancha a eventos que la simulación **ya emite** (`cast`, `swing`, `projectile`, `projHit`, `projBlock`, `hit`, `interrupted`). `src/sim`, `src/meta`, `src/shop`, `src/net` y `server` no importan nada del piloto (prueba unitaria `tests/pilot.test.ts`).
Prueba de paridad (`tests/browser/piloto.py`): misma semilla de IA y mismas entradas **por número de tick** en Original y Piloto → **534 eventos idénticos** (instante, tipo, daño, bloqueo, proyectil); el Guerrero hace 26 por golpe básico y el Arquero 28 (11,2 si lo frena la guardia) en los dos modos.

## 3. Música (pista candidata)
| | |
|---|---|
| Archivos recibidos | `ARENA_LEGENDS_MUSICA_COLISEO_1.mp3` (486 092 B, 25,632 s) y `…_2.wav` (4 915 244 B, PCM 16 bit, 48 kHz estéreo, 25,600 s) |
| Son la misma pista | correlación 0,9999 y mismo RMS (−27,9 dBFS; pico −11,6). Se usó el **WAV** (sin pérdida) |
| Tempo / bucle | 75 BPM → 32 pulsos = 25,6 s exactos (loop natural) |
| Unión del bucle | el WAV tenía un salto de **0,0303** (canal izq.) entre la última y la primera muestra (≈7× el p99 de una diferencia normal) → posible clic. **Copia de bucle**: fundido de salida de 8 ms + entrada de 3 ms → salto **0,0000**. La fuente WAV/MP3 **no se tocó** (`assets-src/audio-private/pilot/`, fuera del repo) |
| Reproducción | `AudioBufferSourceNode` con `loop=true, loopStart=0, loopEnd=duración` (bucle exacto a la muestra, sin los huecos de `<audio loop>`). Mismas cadenas que la música actual: bus de **Música** (volumen y ducking) |
| Formato / peso | **FLAC** (sin pérdida): 1 203 122 B (MP3 160 kbps: 513 165 B; OGG q4: 318 980 B). Se eligió FLAC porque el decodificador lo da con longitud exacta (en MP3 el retardo del codificador puede dejar un hueco en el bucle). Base64 en el HTML ≈1,6 MB |
| Decodificación en el navegador | 25,6 s exactos (1 128 960 muestras a 44,1 kHz); 120–250 ms (Chromium sin GPU), hecha con el primer toque (selector), **no** al entrar al combate → latencia de arranque medida **0 ms** |
| Una sola instancia | revancha ×3, volver al menú y re-entrar: máximo **1** fuente viva a la vez (se reutiliza si se pide mientras se apaga) |
| Procedencia | **adjunto de Mauro, generado fuera de este entorno; autoría y licencia NO verificadas** (se declaró «composición original»). Registrada en `ASSET_LICENSES.md` como *candidata, no versionada, sólo dentro de `dist-piloto`*. **No entra a ningún build público hasta confirmar origen/licencia y que Mauro la apruebe** |
| Música 0 | el bus de música queda en 0 y disparos, impactos, silbidos y ambiente siguen sonando; **Efectos 0** deja la música |

## 4. Tres variantes del ataque básico (Guerrero y Arquero)
Se elige al empezar el lanzamiento (evento `cast`) entre las dos que NO acaban de usarse (**nunca repite seguida**; sorteo con semilla de presentación, no el de la simulación). Cada variante = **gesto** + **sonido**.

**Límite del rig (honesto):** los atlas sólo traen una animación de básico por luchador y no hay huesos para animar. El gesto se logra **reutilizando poses ya horneadas del mismo luchador** como trayectoria + una **capa ligera de transformación del sprite** (empuje, elevación, inclinación, estiramiento; sólo dibujo, nunca la posición simulada, topes ≤ 9 px / 0,11 rad) + **forma del tajo / fogonazo** distintas. No hay animación nueva dibujada a mano: lo que se ve es el límite real de un atlas fijo. Hoja cuadro a cuadro sin sonido: `docs/piloto/gestos_guerrero.png` y `gestos_arquero.png` (filas A, B, C).

| | Gesto (animación del atlas + capa) | Tajo / fogonazo | Sonido |
|---|---|---|---|
| **Guerrero A** | `basic` (la base) · empuje horizontal | tajo largo y fino | barrido de aire 0,7→2,8 kHz + brillo de acero |
| **Guerrero B** | `bash` (compacto) · retroceso corto y salida de revés, leve inclinación contraria | tajo corto e **invertido** | aire breve y seco + «tic» metálico |
| **Guerrero C** | `heavy` (parte desde arriba) · elevación, caída diagonal con inclinación | tajo ancho, diagonal, cálido | aire grave 0,4→1,9 kHz + resonancia larga + golpe sordo |
| **Arquero A** | `basic` · retroceso corto | fogonazo normal | chasquido de cuerda + vibración de cuerda firme |
| **Arquero B** | `snare` (cuerpo ladeado hacia atrás) · encogimiento | fogonazo fino | suelta rápida + silbido agudo fino |
| **Arquero C** | `pierce` (apoyo largo) · retroceso mayor | fogonazo cálido + astillas | golpe de madera + «thrum» grave de cuerda |

**Sonidos por evento confirmado** (un sonido por evento; los repetidos se descartan con una ventana de 60 ms):
- Tajo: sonido de movimiento al `swing` (aire + acero; algo más bajo si falla) · **impacto propio por variante al `hit`** (A armadura+tañido, B metal seco+clic, C metal pesado+sordo+resonancia) · **guardia** (golpe frenado): tañido grave y largo, distinto de cualquier impacto.
- Flecha: suelta al `projectile` (variante) · **silbido fino mientras vuela** (se corta en `projHit`/`projBlock`; tope 3 simultáneos y seguro a 1,7 s) · impacto seco al `hit` · **columna/muro**: sonido de piedra, sin reacción del rival (la reacción sólo nace de un `hit`) · si expira en el aire: sólo disparo + vuelo.
- Atajos de robustez: un ataque cancelado (`interrupted`) no deja variante colgada.

**Reacciones de voz (sin palabras):** 3 por luchador, sintetizadas (diente de sierra + formantes + aliento): Guerrero grave y áspero (≈78–140 Hz), Arquero más agudo y liviano (≈150–250 Hz). Salen del luchador golpeado, ~15 dB bajo el impacto. **20 % de los golpes con daño**, mínimo **1,5 s** por luchador (tiempo de partida); no por fallos, golpes sin daño ni veneno. En las corridas: 8–10 reacciones sobre 49–50 golpes con daño (≈17–20 %, algo menos por la pausa). Son sonidos **sintéticos**: pueden sonar «de videojuego» — es lo que más conviene que juzgue una persona.

## 5. Cuidado con voces y altavoz de celular
Todo el piloto pasa por un bus propio con **filtro grave a 90 Hz** (el altavoz del celular no lo reproduce) y **limitador suave**; presupuesto de voces (14 sostenidas, prioridad a las de arma; máx. observado 4–7, 0 descartadas); sin recorte a la salida final (pico −19 dBFS con el volumen por defecto del perfil de pruebas). Niveles medidos (catálogo, `tools/audio/catalogo_piloto.py`): impactos ≈ −7 dBFS, sueltas −7…−8, tajos −9…−13, reacciones −14…−17, silbido −23 (continuo).

## 6. Qué se verificó y cómo
**Medido/instrumental (navegador Chromium sin GPU, sin parlantes):** todo lo de §2, §3 y §4 de esta lista: `tests/browser/piloto.py` (43 comprobaciones; paridad, variantes, un sonido por evento, Música 0/Efectos 0, una sola instancia, unión del bucle, latencia, niveles, voces) y `tests/pilot.test.ts` (9).
**Escuchado por una persona: NADA todavía.** No se puede afirmar que «suene bien», que el arco suene a medieval sobrio, que arco y espada se distingan con los ojos cerrados, ni que el tema deje espacio a ambos. **No se probó en celular real ni con auriculares.** Los clips permiten oír lo que el juego emite, no sustituyen esa prueba.

**Regresión sobre la compilación pública (`dist/`, sin piloto) con los cambios de este piloto:** tsc limpio · unitarias 341/341 (332 + 9 nuevas) · keyboard 31 · extremes 24 · skin 11 · hud_icons 55 · touch 62 · meta 36 · shop 46 · ranked 23 · teams 46 · audio 20 · ambience 23 · cast_label 25 (todas igual que la línea base). online 38 · webkit_online 12 · sprites 53 (`--dev`) · roster 46 · pwa 42 (todas verdes, igual que la línea base).

## 7. Material para revisar
- `combate_original.mp4` y `combate_piloto.mp4` (16 s, 960×540, mismo combate, un bot juega al jugador; audio = salida final del juego; desfase audio/video ≈ ±0,2 s por alineación por reloj) y sus `.wav`.
- `catalogo_sonidos_piloto.wav` (cada sonido nuevo, uno cada 1,3 s; lista en `tools/audio/catalogo_piloto.py`).
- `docs/piloto/gestos_*.png` (variantes A/B/C cuadro a cuadro, sin sonido).
**Criterios de la prueba (de Mauro):** ¿se distingue arco de espada con los ojos cerrados? ¿las tres animaciones se ven distintas con el sonido apagado? ¿la pista deja espacio a ambos? Escuchar con el combate activo, en el altavoz del celular y con auriculares.

## 8. Después del veredicto
Si se aprueba: extender las tres variantes y sus sonidos a Bárbaro, Pícaro, Mago y Asesino (misma estructura: `pilotCore.ts` GESTURE_ANIM + `pilotSounds.ts`), ajustar probabilidad/pausa de reacciones, confirmar origen/licencia de la pista y recién entonces decidir (por separado) beta pública/raíz. Si no: retirar `--pilot` sin tocar nada más (todo está detrás de `__PILOT__`).
Fuera de este piloto (aparte): rediseño de habilidades y control móvil de 5 botones.

## 9. Archivos
`src/game/pilotCore.ts` (lógica pura) · `pilotSounds.ts` (síntesis) · `pilot.ts` (controlador, selector, etiqueta) · `audio.ts` (pista en bucle, `pilot()`, `playGroup`) · `atlasSkin.ts` (gesto) · `fight.ts` (enganches) · `vfx.ts` (`slash` con forma opcional) · `scripts/build.cjs --pilot` · `tools/audio/preparar_pista_piloto.py`, `catalogo_piloto.py` · `tools/capture/clips_piloto.py`, `gestos_piloto.py`, `tira_animaciones.py` · `tests/pilot.test.ts`, `tests/browser/piloto.py` · `src/i18n/ui/pilot.ts` (6 idiomas).
