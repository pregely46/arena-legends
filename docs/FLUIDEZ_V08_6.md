# Fluidez online, tercera vuelta (v0.8.6) — datos reales de la beta v0.8.5

Parte de una prueba REAL de la beta `v0.8.5+9267687` contra Render: Chrome de escritorio (flechas) contra iPhone (joystick), sala privada Guerrero vs Asesino. El dueño ve «saltos» al mirar al rival **desde la PC** (el rival es el iPhone con joystick), pero desde el iPhone el rival (PC) se ve bien. Todo lo de abajo se midió en el banco `tests/netperf.ts` (servidor real en el proceso + proxy de latencia + los mismos `OnlineRunner`/`Predictor` del juego); es de laboratorio, **no** hay iPhone, GPU ni Render real.

## 1. «El cliente recibe 5–7 estados/s» — era el contador del panel, no la red

Evidencia a favor de que **no** llegaban 5–7 estados/s:
- La **edad p95 del estado al dibujar** era ≈ 60 ms: con un estado cada 150–200 ms la edad p95 sería ≥ 150 ms. Y el jitter de llegada era de 7–15 ms.
- El servidor mandaba lo esperado: `snapshotEvery=3` (20 Hz), reloj sano, 0 estados omitidos.
- Causa en el código: `NetMetrics.since` se fijaba al **abrir la conexión** y `reset()` solo se llamaba en las pruebas. En una sala privada, el tiempo de espera del rival (decenas de segundos) entraba en el divisor: `estados/s = estados / (tiempo desde que se abrió la conexión)`. Lo mismo diluía KB/s y correcciones px/s, y el «mayor paso» era el máximo de TODA la sesión (incluida la espera y partidas anteriores).
- Arreglo: las métricas se reinician al crear el `OnlineRunner` y las tasas cuentan desde el **primer estado de la partida**. En el banco (RTT ≈ 350 ms, jitter 80 ms) el cliente recibe **20,0–20,1 estados/s** (`estados/s` en todas las corridas).
- Servidor: el log `reloj` ahora incluye `estados enviados X/s por jugador (esperado 20)` y `omitidos por cola N`, para confirmarlo en Render sin suposiciones. La política de contrapresión no cambió (solo omite estados si `bufferedAmount` > 256 KB, o sea ≈ 20 s de conexión detenida) y la prueba nueva comprueba que con red sana se envían ≈ 20/s por jugador y 0 omitidos.
- Coalescencia del servidor: solo actúa al recuperar pasos atrasados (envía el más nuevo); no reduce la tasa con el reloj sano (p50 ≈ 15 ms).
- Cliente: no descarta estados; cada uno se procesa en orden (los viejos se ignoran por número de paso).

## 2. «Mayor paso 273 px»

El panel mezclaba dos cosas: las correcciones continuas (tope 12 px por paso, no pueden pasar de ahí) y los **saltos secos** (error ≥ 220 px: se corrige de golpe, a propósito). 273 px solo puede ser un salto seco, y la sesión incluía todo desde la conexión. Causas posibles: (a) una **habilidad de desplazamiento** del Asesino/Guerrero (parpadeo/paso sombrío 240–340 px, salto 250, embestida): el estado del rival llega ≈ RTT/2 después de usarla y el cliente nunca predice las habilidades del rival (la entrada «mantenida» descarta las pulsaciones), así que se ve como teletransporte; (b) la ráfaga tras la tardía de 218 ms del arranque (el `new Match` tarda en el CPU 0,1 de Render); (c) una resincronización.
- El panel `?netdebug=1` ahora separa «mayor paso» (continuo, ≤ 8 px) de **«saltos secos N (máx X px, míos M)»** y muestra «**último salto seco**: rival/yo, px, tick y causa» (`habilidad a2` si subió de golpe un recargo, o «corrección grande sin habilidad»). Con una captura se sabe cuál fue. **No pude reproducir un salto seco en carrera normal** en el banco (0 saltos secos en 30 corridas de 25 s con RTT 350 y jitter 80 sin habilidades): lo más probable es (a).

## 3. Asimetría PC ↔ iPhone: stick táctil que tiembla entre direcciones vecinas

Banco: el rival usa un stick analógico que oscila ≈ 9–10 veces por segundo cruzando el umbral entre dos direcciones vecinas; la PC mueve con ocho direcciones exactas (como las flechas). RTT ≈ 350 ms, jitter 80 ms, 25 s, 3 repeticiones, cliente A = «PC» mirando al rival.

Cambios (el protocolo sigue siendo de 8 direcciones y los límites/validadores no cambian):
- **Histéresis en la cuantización del stick** (`STICK.off = 0,28`): una dirección ya activa se mantiene hasta que la lectura baja de 0,28 (el umbral de activación sigue en 0,4). Sin trama previa la cuantización es la de siempre.
- **Entrada del rival suavizada cuando tiembla** (`Predictor.peerSmooth`): si cambia de dirección ≥ 4 veces en 30 pasos, se lo predice con la dirección **promedio** de los últimos 12 pasos (el promedio de las entradas es la velocidad media real) en lugar de la última, que a esa frecuencia suele ser la contraria. Con giros deliberados (cada ≥ 0,5 s) se usa la entrada exacta.
- **Tope de corrección visible 12 → 8 px por paso** (menos «salto» a costa de algo más de rezago).

Resultados (medias de 3 corridas; `vel` = velocidad visible del rival entre cuadros, ≈ 250 px/s corriendo):

| Variante (stick tembloroso, RTT 350/jitter 80) | Error rival media / p95 (px) | Correcciones px/s | Velocidad visible p95 / p99 (px/s) |
|---|---|---|---|
| v0.8.5 (antes) | 22,0 / 82 | 203 | 845 / 990 |
| + histéresis + promedio del rival | 20,3 / 79 | 179 | 843 / 988 |
| + tope 8 px (**v0.8.6**) | 24,7 / 95 | 197 | 734 / 750 |
| (probado: tope 6 px sin lo anterior) | 26,9 / 93 | 183 | 616 / 626 |

Entrada normal (sin temblor), mismo ping: antes 15,4 / 99 y p99 1000 px/s; v0.8.6 19,5 / 101 y p99 750 px/s.

Lectura honesta:
- La histéresis + el promedio del rival dan una mejora **chica y consistente** (−8 % de error medio, −12 % de correcciones), pero dentro del ruido entre corridas de 25 s; no la declaro como medida firme.
- **El tope de 8 px sí es una medida clara pero es un compromiso:** el pico de velocidad visible del rival baja un 24 % (990 → 750 px/s) y el error medio sube ≈ 3–4 px. Sigue habiendo cuadros con corrección (≈ 14–19 % de los cuadros pasan de 2× la velocidad de carrera): el error de predicción del rival, a este ping, es del orden de 15–25 px y se absorbe, no desaparece.
- Con un cambio de dirección cada ≈ 100 ms y 175 ms de ida, el servidor ya movió al rival antes de que la PC se entere: ninguna técnica del cliente lo evita; solo se puede elegir entre más salto o más rezago.

## Lo que NO se hizo (decisión del dueño)
El error viene de que el cliente muestra al rival **extrapolado ≈ RTT hacia adelante** (así ve dónde estará cuando llegue mi golpe). Mostrar al rival con solo RTT/2 de extrapolación bajaría el error a la mitad, pero lo dibujaría ≈ 48 px atrás de donde el servidor evaluará mi ataque (cambia la sensación de combate). No se implementó ni se midió.

## No medido
FPS/cuadro reales en iPhone, red móvil real, CPU real de Render, y si el dueño percibe mejor el rival con estos cambios.
