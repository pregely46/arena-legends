# Fluidez del modo online — informe v0.8.4 (antes/después medido)

**Qué se pidió:** el dueño probó la beta `37c9a4f` en iPhone vs PC: sin desconexiones, pero «un poco trabado». Sin funciones nuevas, sin servidor pago, sin tocar claves ni seguridad.

## 1. Cómo se midió (y qué NO se pudo medir)
- **Herramienta:** `npx tsx tests/netperf.ts [msIda] [jitterMs] [segundos] [stallPct] [stallMs]` — servidor real en proceso + proxy con latencia/jitter (`tests/helpers/latproxy.ts`, sin reordenar, como TCP) + los MISMOS `NetClient`, `Predictor` y `OnlineRunner` del juego con dos jugadores sintéticos que cambian de dirección cada 0,3–1,0 s con stick analógico. Las métricas salen de `src/net/metrics.ts` (anillos de tamaño fijo; costo despreciable).
- **Escenarios:** (a) ida 110 ms ± 25 (RTT ≈ 220 ms, como iPhone→Ohio), (b) ida 110 ms ± 60 (red móvil inestable), (c) como (a) más una detención de 400 ms en el 0,5 % de los mensajes (cortes cortos de radio). 25 s medidos por corrida, 2 corridas por escenario y versión, A y B promediados.
- **Antes** = `37c9a4f` + solo la instrumentación (mismo suavizado, estados completos cada 4 pasos) en un worktree aparte. **Después** = esta versión.
- **NO medible aquí:** FPS reales ni tiempo de dibujado de un iPhone (sin GPU ni celular; Chromium con SwiftShader por software da ≈8 FPS con dos páginas a la vez, número que **no** representa a un iPhone). Tampoco la red móvil real ni la CPU de Render Free (solo emulada con `THROTTLE_PCT`). Por eso el juego ahora puede mostrar sus propias cifras en el aparato real: abrí la beta con **`?netdebug=1`** y arriba del campo aparece `● 220 ms · 20/s · edad 70 ms · err 8/60 px · salto 10 · 58 fps · cuadro p95 22 ms · 12 KB/s`. Con `?debug=1` también existe `__netReport()` en la consola.

## 2. Qué hacía la sensación de traba (medido en el «antes»)
| Métrica (escenario a, RTT ≈ 220 ms) | Antes |
|---|---|
| Estados recibidos | 15/s, intervalo p95 ≈ 100 ms |
| Tamaño de cada estado | 1570 B (≈ 23,6 KB/s de bajada por jugador) |
| Edad del último estado al dibujar (p95) | ≈ 79 ms (≈ 150 ms con cortes de 400 ms) |
| Error del rival respecto de lo corregido: media / p95 / máx | 5,5 / 37 / 125–234 px |
| **Corrección visible en UN solo paso: p99 / máx** | **≈ 57 / 125–234 px** |
| Coste de rehacer los pasos al llegar un estado | 0,04 ms (despreciable) · lógica del cuadro < 0,1 ms |
- **Causa principal:** cuando el rival cambia de dirección, el cliente (que lo predice con su última entrada conocida, ya vieja por el ping) se equivoca hasta 120+ px; el suavizado anterior corregía **una fracción por cada estado recibido** y descartaba el resto: el rival «pegaba saltos» de decenas de px 15 veces por segundo, y la velocidad de corrección dependía de los estados por segundo.
- **No era:** CPU del cliente (la parte de red cuesta < 0,1 ms/cuadro), CPU del servidor (≈ 1,7 % de un núcleo por partida con Render emulado a 0,1 CPU: 59,8 ticks/s sostenidos), ni TCP_NODELAY (`ws` ya lo activa; verificado en `node_modules/ws`) ni la compresión (ya desactivada).

## 3. Qué se cambió
1. **Suavizado continuo (`src/net/predict.ts`):** la partida queda en el estado corregido, pero lo que se ve sigue desde donde estaba y el error se absorbe en **cada paso** (constante 50 ms, tope 10 px/paso); solo errores > 220 px (parpadeo/embestida reales) se aplican de golpe. La velocidad de corrección ya no depende de los estados por segundo.
2. **Estado compacto (`src/net/snapshot.ts`):** cada luchador envía solo los campos distintos del luchador recién creado (ambos lados lo calculan igual). **Negociado** por `hello.caps` bit 0: un cliente viejo sigue recibiendo el estado completo; la expansión es idéntica al original (probado con 36 combinaciones de clases × 3 arenas).
3. **Estados cada 3 pasos (20/s) en vez de 4 (15/s)** (`SNAPSHOT_EVERY`, por defecto 3; se puede volver a 4 en Render sin tocar código). Con el estado compacto, 20/s cuestan **menos** bytes que 15/s antes.
4. **Servidor:** `setNoDelay`/`setKeepAlive` explícitos al aceptar la conexión; **deriva del reloj** medida con partidas activas (`/metrics` → `clock`: p50/p99/máx del intervalo entre pasadas, pasadas tardías) y una línea en el log cada 30 s: `reloj N pasadas intervalo p50 … p99 … máx … tardías>25ms … partidas … cpu …%`.
5. **Diagnóstico en el cliente:** `NetMetrics`, `?netdebug=1`, `__netReport()`.

## 4. Resultado medido (promedio de 2 corridas, mismos escenarios)
| Escenario | Build | KB/s ↓ | B/estado | estados/s | Edad p95 (ms) | Intervalo p95 (ms) | Error rival media / p95 / máx (px) | **Salto por paso p99 / máx (px)** | px corregidos/s |
|---|---|---|---|---|---|---|---|---|---|
| a) 220 ms ± 25 | antes | 23,6 | 1570 | 15 | 80 | 101 | 5,4 / 37 / 140 | **58 / 140** | 87 |
| | después | **12,1** | **605** | 20 | **68** | **85** | 8,4 / 60 / 131 | **10 / 10** | 86 |
| b) 220 ms ± 60 | antes | 23,5 | 1570 | 15 | 119 | 142 | 6,7 / 37 / 156 | **50 / 156** | 120 |
| | después | **12,1** | **606** | 20 | **96** | **122** | 11,1 / 68 / 155 | **10 / 10** | 122 |
| c) a + cortes 400 ms | antes | 23,6 | 1570 | 15 | 158 | 100 | 5,8 / 36 / 234 | 46 / 234 | 103 |
| | después | **12,1** | **604** | 20 | **104** | **84** | 10,3 / 71 / 223 | **10 / 223*** | 99 |
\* en (c) un corte de 400 ms produce un error > 220 px y se aplica de golpe (igual que antes); es el límite de la red, no del suavizado.
- **Mejora real, medida:** los saltos visibles por paso bajan de ≈ 50–60 px (p99) y 125–234 px (máx) a **10 px como máximo** (salvo cortes de red largos); el tráfico baja **49 %** (23,6 → 12,1 KB/s) aun con 33 % más estados; la edad del estado al dibujar baja 15–35 %; el intervalo p95 entre estados baja ≈ 15 %.
- **Costo asumido (medido):** el rival **se dibuja más rezagado respecto de su posición ya corregida**: error medio 5,4 → 8,4 px y p95 37 → 60 px (en los pasos posteriores a un cambio de dirección del rival se desliza en vez de «pegar el salto»). Es la compensación suavidad ↔ precisión; se ajusta con `tau`/`maxStep` en `DEFAULT_SMOOTH`. El daño, la salud y los golpes siguen siendo los del servidor.
- Total de píxeles corregidos por segundo: igual (≈ 86): se corrige lo mismo, repartido en el tiempo.
- Servidor (`tests/load.ts`, 1 partida, CPU emulada al 10 %): 4 y 2 pasos → 59,8 ticks/s y 1,7 % de núcleo ambos (sin diferencia medible); no se observó pérdida de ticks.

## 5. Navegador (Chromium, sin GPU) — solo comparativo, NO representa un iPhone
`tests/browser/netperf.py` (2 clientes, uno «iPhone» táctil 844×390 DPR 3 con CPU ×4 más lenta): coste de JavaScript por cuadro antes 5,2 ms (escritorio) / 13,5 ms (móvil ×4) → después 5,5 / 14,8 ms (dentro del ruido de una máquina cargada con dos páginas de dibujado por software); la **lógica** de `update` p95 2,7→4,2 ms y 8,8→10 ms. Es decir: **el trabajo de red no pesa en el hilo principal; lo que pesa es el dibujado de Phaser**, que aquí no se puede medir sin GPU. Con `?netdebug=1` en el iPhone se verán los FPS y el p95 del tiempo de cuadro reales. No se cambió resolución/DPR ni efectos en táctiles por no poder medirlos (cambiarlos a ciegas arriesga el aspecto sin garantía de ganar fluidez).

## 6. Qué es límite físico y qué es mejorable
- **Límite físico:** el ping ≈ 200–250 ms a Ohio (plan gratuito de Render, región fija). El cliente nunca puede saber lo que hace el rival hasta ≈ ½ RTT + el intervalo entre estados después de que lo hizo, y lo que ve de él es ≥ ½ RTT viejo. Eso no se arregla con código; lo único es **elegir la región más cercana al crear el servicio** (en Render Free la región se elige al crear; cambiarla implica un servicio nuevo — decisión del dueño, gratis) o jugar en la misma red.
- **Cortes de radio (> 300 ms):** un corte largo de la red móvil produce un error grande y un salto al volver; es inevitable con TCP.
- **Arranque en frío:** Render Free se duerme tras 15 min sin tráfico y tarda ≈ 1 min en despertar (el cliente ya lo muestra y espera). Un «keep-alive» real exigiría un pinger externo (otro servicio) o un plan pago: **no se implementó** por las reglas del proyecto (solo Render y Supabase gratuitos). Alternativa sin servicio nuevo: abrir la pantalla online unos minutos antes de jugar.
- **Mejorable sin gastar (no hecho, por riesgo/medición):** interpolar al rival con un búfer adaptativo en lugar de predecirlo (cambio grande del modelo; mostraría al rival siempre ≈ RTT/2 + búfer atrás pero sin errores de predicción), y medir el dibujado en el iPhone real con `?netdebug=1` antes de recortar efectos.

## 7. Pruebas nuevas
`tests/fluidez.test.ts` (6) y 2 en `tests/snapshot.test.ts`: suavizado (tope por paso, convergencia, teletransporte real, independencia de la frecuencia de estados), estado compacto idéntico al completo (36 combinaciones), negociación (cliente viejo recibe completo; nuevo pesa < 60 %), `hello.caps` validado, deriva del reloj medida, `Ring`/`NetMetrics`.
