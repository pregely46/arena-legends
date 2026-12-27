# AUDITORÍA DEL MULTIJUGADOR — ARENA LEGENDS v0.8.6

Documento autónomo: está escrito para que otra persona o IA lo analice **sin el historial de la conversación**. No contiene claves, contraseñas ni tokens (ver §14).
Fecha de la auditoría: 2026-12-18 · Código auditado: rama `claude/arena-legends-v0.8-online`, versión del juego **v0.8.6** (commit `810cd72`; esta auditoría solo agrega la herramienta `tests/netaudit.ts`, datos y documentos: **no cambia el juego**).

> **Actualización v0.8.7 (2026-12-18):** una revisión independiente halló que el banco `tests/netaudit.ts` procesaba cada estado dos veces (Bot + OnlineRunner sobre el mismo Predictor). Corregido y repetidos los escenarios representativos: diferencias ≤ 1,1 puntos, **las conclusiones de este documento no cambian** (`docs/FLUIDEZ_V08_7.md` §2, datos en `docs/auditoria_datos/audit5_corregido/`). Ese informe también contiene la implementación experimental del filtro visual (A/B/C) y las pruebas de combate real.

---

## 0. Resumen ejecutivo (leer primero)

**Síntoma:** en una partida online real (PC con Chrome + iPhone, servidor en Render, región Ohio) el personaje propio se ve fluido pero el **rival se ve «a saltos»**. En la prueba del dueño el efecto es asimétrico: desde el iPhone el rival (PC) se ve bien; desde la PC el rival (iPhone) se ve a saltos.

**Diagnóstico (E = B + C, con A descartada con evidencia y D no demostrada):**

| Causa candidata | Veredicto | Evidencia principal |
|---|---|---|
| **A. Infraestructura del servidor** (CPU, memoria, tasa de actualización, Render gratis) | **DESCARTADA** | El cliente recibe **20,0 estados/s en todos los escenarios**; tick del servidor 55–94 µs; reloj del servidor p50 14,4–14,8 ms (objetivo 16,7), 0 pasadas tardías; en Render real: CPU 1,2–2,3 %, reloj p50 14,5–15 / p99 16,6–17. (Tablas 1 y logs del dueño.) |
| **B. Latencia geográfica** (RTT 272–340 ms hasta Ohio; Render no tiene región en Sudamérica) | **CAUSA RAÍZ (cuantitativa)** | La fracción de cuadros con saltos crece de forma monótona con el RTT: 0,0 % local · 0,2 % RTT 50 · 2,4 % RTT 100 · 5,5 % RTT 150 · 8,2 % RTT 200 · 10,6 % RTT 250 · 20 % RTT 300 ±160 con stick tembloroso (Tabla 2). |
| **C. Arquitectura de sincronización** (el rival se dibuja *extrapolado ≈ 1 RTT hacia adelante* con su última entrada conocida y se corrige de golpe al llegar la verdad) | **MECANISMO que convierte la latencia en saltos** | La velocidad visible p99 es ≈ 757 px/s = 250 (carrera) + 8 px/paso × 60 (tope de corrección). Cada cambio de dirección del rival genera un error de ≈ velocidad × (tiempo que tardamos en enterarnos) que se absorbe a ≤ 480 px/s extra. Con interpolación (sin predecir) los saltos bajan a 0–1 % en los mismos escenarios (Tabla 2). |
| **D. Dibujado del cliente** (FPS bajos, cuadros irregulares) | **NO explica la frecuencia de saltos**; solo agranda un poco el pico | Con 60/38/30 FPS regulares: 8,7 / 7,2 / 8,4 % (Tabla 3, sin tendencia). Con cuadros irregulares de 20–60 ms (≈ Chrome del dueño): 12,1 % vs 11,9 % con cuadros regulares; p99 de velocidad 912 vs 756 px/s (Tabla 7). Local con cuadros irregulares: 0,0 %. |
| **Asimetría PC↔iPhone** | **NO reproducida por la causa que se sospechaba** | En el banco la suavidad que ve cada jugador depende del **RTT propio** del que mira, no del dispositivo del rival ni del stick (Tabla 6; el stick tembloroso suma 1–2 puntos). Falta medir el RTT de cada dispositivo por separado (ver §12). |

**Conclusión práctica.** No hay un «bug» en el servidor ni en el ritmo de datos. Con ~300 ms de RTT el diseño actual (predicción completa del rival) produce saltos visibles en ≈ 10–15 % de los cuadros, y ningún ajuste de parámetros lo elimina; solo se puede (1) **bajar el RTT** (servidor en São Paulo), (2) **cambiar cómo se dibuja al rival** (filtro de presentación o interpolación con compensación de latencia en el servidor), o ambas. El cambio de **mejor relación riesgo/beneficio** es combinar (1) + un filtro de presentación (§10). Cualquier solución debe validarse con partidas reales; este entorno no tiene Render, ni iPhone, ni GPU.

**Lo que NO se pudo medir aquí (honestidad):** Render real (la red del entorno de pruebas no llega a Render/Supabase/GitHub Pages), RTT real Argentina→São Paulo, percepción humana, dibujado con GPU, un iPhone real. Todo lo medido es *simulación en proceso con el código real del servidor, del cliente de red y del predictor*, con proxies de latencia/jitter que no reordenan (como TCP).

---

## 1. Qué es el juego y qué se pidió preservar

ARENA LEGENDS: combate de arena 1 vs 1 (Phaser 3.90 + TypeScript, un único `dist/index.html`), 6 luchadores, 3 arenas, modos locales (vs IA, local 2 jugadores, equipos), tienda/economía local, perfil/rangos/logros, 6 idiomas y, desde v0.8, **modo online** (servidor autoritativo + cuentas Supabase + ranking + amigos). Todo lo que no sea la capa de comunicación/sincronización debe preservarse tal cual: personajes, animaciones, combate, controles, mapas, interfaz, tienda, cuentas, base de datos, ranking, progreso y modos offline.

## 2. Arquitectura del online (mapa del código)

```
 Navegador (PC / iPhone)                         Servidor (Render, Node 20 + ws, Ohio)            Supabase
 ─────────────────────────                       ─────────────────────────────────────            ────────
 FightScene (Phaser)  ── dibuja Match.fighters   server/index.ts   HTTP + /health + upgrade WS    Auth, perfiles,
   │  advance(realDt, input)                     server/hub.ts     salas, colas, API, tasas        economía online,
 src/game/onlineRunner.ts  (paso fijo 1/60 s)    server/host.ts    UNA partida: Match a 60 Hz      ranking, amigos
   │ pred.step(input) · pred.onSnapshot(m)         · cola de entradas por jugador                  (migraciones en
 src/net/predict.ts  (Predictor)                   · snapshot cada `snapshotEvery`=3 ticks (20 Hz)  supabase/migrations)
   │  usa src/sim/Match (el MISMO código)          · relé `pin` de la entrada del rival
 src/net/client.ts (WebSocket, RTT, latidos)     server/{backend,supabase,rewards}.ts
 src/net/protocol.ts (mensajes, validadores)     server/config.ts (variables de entorno)
 src/net/snapshot.ts (estado compacto)
 src/net/metrics.ts  (panel ?netdebug=1)
```
`src/sim/` es la simulación pura y determinista (paso fijo 1/60 s) que usan **a la vez** el servidor (autoridad) y el cliente (predicción). Reglas del proyecto: la simulación manda; la animación es solo visual.

**Flujo por cuadro de red:**
1. El cliente avanza `Predictor.step(input)` a 60 Hz fijo (independiente de los FPS de dibujado: `OnlineRunner.advance` acumula `realDt`, máx. 8 pasos), empaqueta la entrada como trama `[seq, mx, my, flags, press, ax, ay]` (cuantizada, con histéresis del stick) y la envía en lotes (`NET.inputBatch`).
2. El servidor encola las tramas por jugador, consume 1 por tick (2 si la cola > 4, fundidas; máx. 24 en cola), avanza `Match` y, **cada 3 ticks**, difunde un `snap` con el estado compacto y el `ack` (última trama procesada de cada jugador) y la última entrada de cada uno. Además relaya cada trama de un jugador al otro como `pin` (capacidad negociada, caps bit1).
3. El cliente, al recibir `snap`: `importState` del estado del servidor, **re-aplica las tramas propias no confirmadas** (≈ RTT/16,7 pasos) con la entrada propia real y **la última entrada conocida del rival mantenida** (`remote`), y así *predice a ambos luchadores hasta «ahora»*. La diferencia entre lo que se veía y lo recalculado es un error que **no se aplica de golpe**: `absorb()` lo descuenta de a poco en cada paso (constante de tiempo adaptativa 25–70 ms, tope 8 px por paso, y si el error ≥ 220 px se salta de golpe: parpadeo/embestida reales).
4. `perspective()` da la vista «yo = luchador 0». FightScene interpola con `alpha = acc/fixedDt` entre `px,py` y `x,y`.

**Consecuencia de diseño clave (núcleo del diagnóstico):** el propio personaje se predice con *sus* entradas reales (error casi nulo → se ve fluido), pero el rival se dibuja **adelantado ≈ un RTT completo** (una ida para que su entrada llegue al servidor + una vuelta para que el servidor nos la cuente) usando una entrada que *no conocemos todavía*. Cada vez que el rival cambia de dirección, frena, ataca o choca, la predicción estaba equivocada durante ≈ ida–RTT; al llegar la información aparece un error de ≈ velocidad × retraso (p. ej. 250 px/s × 0,15 s ≈ 37 px) que se absorbe a hasta 480 px/s *extra*: **eso es el «salto»**.

### Archivos y parámetros relevantes
| Archivo | Qué contiene | Parámetros que importan |
|---|---|---|
| `server/config.ts` | variables de entorno | `snapshotEvery` (SNAPSHOT_EVERY, def. 3), límites de conexiones/salas, `reconnectGraceSec`, `pauseBudgetSec` |
| `server/host.ts` | partida en el servidor | cola de entradas, `maxQueue`=24, fusión 2/tick si cola>4, bucle monótono a 60 Hz, difusión de `snap`/`pin`, contadores `snapsOut`/`snapsOmitted` |
| `server/hub.ts` | salas, colas, API | tasas por conexión, tiras (strikes), `originOk`/`ALLOWED_ORIGINS` (**no se debe puentear**), log `estados enviados X/s por jugador` |
| `src/net/predict.ts` | `Predictor` | `DEFAULT_SMOOTH = {tau .045, tauMin .025, tauMax .07, tauPorMs .0015, maxStep 8, snapAt 220}`, `peerSmooth` (promedia la entrada del rival si cambia ≥ 4 veces en 30 pasos) |
| `src/net/protocol.ts` | mensajes y validación | `NET.maxQueue`, `NET.inputBatch`, `STICK={on:.4,off:.28}` (histéresis), `packInput(seq,input,prev)` |
| `src/net/metrics.ts` | panel `?netdebug=1` | FPS, p95 de cuadro, RTT, jitter, estados/s (reiniciado por partida desde v0.8.6), edad del estado, error del rival, «saltos secos» y causa del último |
| `src/game/onlineRunner.ts` | puente con la escena | paso fijo, lotes de entrada |
| `tests/netaudit.ts` | **banco de esta auditoría** | ver §13 |

## 3. Historial de cambios del multijugador (qué sirvió y qué no)

| Versión | Cambio | Resultado medido / estado |
|---|---|---|
| v0.8 | servidor autoritativo + predicción + snapshots 20 Hz | base; funciona, con saltos del rival a RTT alto |
| v0.8.1 / .2 | robustez de conexión; bucle de cierres 1008 | **efectivo** (no más desconexiones); no afecta a la suavidad |
| v0.8.3 | stick fraccionario → `bad_message` 1008 | **efectivo** (causa raíz del bucle) |
| v0.8.4 | estados compactos, suavizado continuo (en vez de mezcla por estado), métricas | compactos: −ancho de banda; suavizado: **mejora parcial** (la velocidad de corrección ya no depende de los estados/s), el rival sigue extrapolado |
| v0.8.5 | relé `pin` de la entrada del rival, ventana adaptativa, bucle del servidor monótono, HUD/anillo baratos | `pin` **efectivo** (el rival se entera ≈ una ida antes); resto: menor costo por cuadro. **No eliminó los saltos a RTT ≈ 300** |
| v0.8.6 | reinicio de métricas por partida (el «5–7 estados/s» era un **error del contador**, no de la red), histéresis del stick, suavizado de la entrada del rival, tope de corrección 12→8 px | corrige el diagnóstico equivocado; el tope 8 baja el pico (medido en v0.8.6: p99 de velocidad visible del rival 990 → 750 px/s) pero la frecuencia de saltos no cambia: el diseño sigue extrapolando |
| **Lección** | Ajustar `tau`/`maxStep`/estados por segundo **no puede arreglar** el problema porque la frecuencia depende del RTT y del diseño de dibujo del rival (Tabla 2). No repetir ese tipo de ajuste. |

## 4. Datos reales del dueño (beta v0.8.5, PC Chrome + iPhone, servidor Render Ohio)
RTT 272–340 ms · jitter de RTT 85–88 ms · jitter de llegada de estados 7–15 ms · edad del estado p95 ≈ 60 ms · FPS 36–42 (Chromium con dibujado por software; cuadro p50 23–25 ms, p95 39–50 ms; lógica 2,7–4,9 ms) · error del rival 8–10 px (p95 52) · logs de Render sanos (reloj p50 14,5–15 ms, p99 16,6–17, CPU 1,2–2,3 %, `snapshotEvery=3`, una pasada tardía de 218 ms al inicio y 2 resincronizaciones). El «5–7 estados/s» del panel fue un error de contador (corregido en v0.8.6; el log del servidor confirma 20/s).
Validez del banco: con RTT ≈ 250–300 y poco jitter de llegada, el banco da «error del rival» y p95 del orden de lo que midió el dueño → el banco reproduce el régimen real.

## 5. Método de las pruebas comparativas (Parte 2 del encargo)
- `tests/netaudit.ts`: servidor **real** (`startServer`, el mismo `Match` a 60 Hz) en el mismo proceso + **dos clientes reales** (`Bot` + `OnlineRunner` + `Predictor` + `NetClient`) unidos al servidor por un proxy de latencia/jitter por jugador (`tests/helpers/latproxy.ts`, TCP: sin reordenar). Cada partida dura 25 s, 2 repeticiones por escenario; la «verdad» es el estado del servidor en cada tick.
- Se **separan** (a) la tasa de datos que llega del servidor (estados/s, intervalos) de (b) la suavidad *dibujada* y de (c) el FPS de dibujado (se simulan 60/38/30 FPS regulares y cuadros irregulares de 20–60 ms).
- Métrica de salto: % de cuadros en que el rival se mueve a más de **2× la velocidad de carrera** (550 px/s; carrera ≈ 250). También velocidad visible p50/p95/p99/máx, distancia a la verdad *ahora* y *cuando llega mi acción* (ahora + ida; es lo que importa para acertar golpes), cola de entradas del servidor y salud del servidor.
- Estrategias de dibujo del rival: `actual` (el juego), `interp100`/`interpAd` (solo estados del servidor interpolados con retraso fijo 100 ms / adaptativo 70–180 ms; experimento) y filtros de 2.º orden sobre el rival predicho (T = 120/200 ms; experimento, solo presentación).
- **Servidor local** = RTT ≈ 1 ms (referencia). **Render real**: NO medible desde este entorno; se usan los datos del dueño (§4). **Latencias simuladas:** 50/100/150/200/250 ms de RTT constantes; variables (RTT 200 ±80, RTT 250 ±160); con cortes de 300 ms en 1 % de los mensajes; stick tembloroso; enlaces asimétricos.
- Limitaciones: el humano simulado cambia de dirección cada 0,3–1,0 s (stick analógico), no es una persona; no hay dibujado real; los proxies no pierden paquetes (TCP los retrasa); un servidor real tiene su propio jitter de ruta.

## 6. Resultados medidos
Los datos crudos (JSON) están en `docs/auditoria_datos/` (audit = matriz de latencias; audit2 = FPS y filtros; audit3 = enlaces asimétricos; audit4 = cuadros irregulares). Se regeneran con `tests/netaudit.ts` (§13).

### Tabla 1 — Datos del servidor al cliente y salud del servidor (media de 2 corridas de 25 s)

| Escenario | RTT medido (ms) | Estados/s | Intervalo entre estados p50 / p95 / máx (ms) | KB/s ↓ | Tick servidor (µs) | Reloj servidor p50 / p99 (ms) | Pasadas tardías |
|---|---|---|---|---|---|---|---|
| Local (sin red) | 1 | 20.0 | 50 / 51 / 53 | 11.7 | 94 | 14.7 / 16.9 | 0 |
| RTT 50 ms | 50 | 20.0 | 50 / 54 / 56 | 11.7 | 82 | 14.6 / 16.9 | 0 |
| RTT 100 ms | 100 | 20.0 | 50 / 57 / 60 | 11.8 | 66 | 14.8 / 16.9 | 0 |
| RTT 150 ms | 148 | 20.0 | 50 / 61 / 66 | 11.8 | 74 | 14.6 / 16.9 | 0 |
| RTT 200 ms | 202 | 20.0 | 50 / 64 / 70 | 11.8 | 62 | 14.6 / 16.9 | 0 |
| RTT 250 ms | 252 | 20.0 | 50 / 66 / 72 | 11.8 | 69 | 14.4 / 16.9 | 0 |
| RTT 200 ±80 (ida 100 ±40) | 220 | 20.0 | 50 / 104 / 126 | 11.8 | 82 | 14.6 / 16.9 | 0 |
| RTT 250 ±160 (ida 125 ±80) | 272 | 20.0 | 40 / 140 / 200 | 11.8 | 76 | 14.6 / 16.9 | 0 |
| RTT 250 ±80 + cortes de 300 ms (1 % de mensajes) | 268 | 20.0 | 46 / 105 / 391 | 11.8 | 68 | 14.7 / 16.9 | 0 |
| RTT 200, rival con stick tembloroso | 202 | 20.0 | 50 / 64 / 68 | 12.0 | 55 | 14.4 / 16.9 | 0 |
| RTT 300 ±160, rival con stick tembloroso | 364 | 20.0 | 38 / 144 / 199 | 12.0 | 66 | 14.4 / 16.9 | 0 |

### Tabla 2 — Cómo se ve al rival según la estrategia de dibujo (media de 2 corridas)

`actual` = lo que hace el juego hoy. `interp` = experimento: solo estados del servidor interpolados con retraso (`interpAd` = retraso adaptativo 70–180 ms). Velocidad de carrera real ≈ 250 px/s. **Saltos** = % de cuadros en que el rival se mueve a más de 2× esa velocidad.

| Escenario | Estrategia | Velocidad visible p50 / p95 / p99 (px/s) | % cuadros > 2× | Distancia a la verdad AHORA media / p95 (px) | Distancia a la verdad cuando llega mi acción media / p95 (px) |
|---|---|---|---|---|---|
| Local (sin red) | actual | 234 / 259 / 264 | 0.0 % | 5.5 / 8.8 | 5.5 / 8.8 |
|  | interp adaptativo | 221 / 250 / 250 | 0.0 % | 11.0 / 17.5 | 11.0 / 17.5 |
|  | interp 100 ms | 221 / 250 / 250 | 0.0 % | 15.7 / 25.0 | 15.7 / 25.0 |
| RTT 50 ms | actual | 241 / 270 / 420 | 0.2 % | 7.7 / 11.8 | 3.8 / 6.6 |
|  | interp adaptativo | 227 / 250 / 250 | 0.0 % | 14.8 / 22.9 | 18.7 / 29.2 |
|  | interp 100 ms | 227 / 250 / 250 | 0.0 % | 19.5 / 30.4 | 23.4 / 36.7 |
| RTT 100 ms | actual | 243 / 400 / 684 | 2.4 % | 12.2 / 18.8 | 5.2 / 15.0 |
|  | interp adaptativo | 222 / 250 / 258 | 0.0 % | 18.4 / 29.0 | 26.2 / 41.5 |
|  | interp 100 ms | 224 / 250 / 250 | 0.0 % | 23.1 / 36.3 | 30.8 / 48.8 |
| RTT 150 ms | actual | 245 / 592 / 738 | 5.5 % | 18.6 / 29.8 | 9.3 / 27.5 |
|  | interp adaptativo | 216 / 256 / 270 | 0.0 % | 22.6 / 35.8 | 34.0 / 54.5 |
|  | interp 100 ms | 222 / 250 / 250 | 0.0 % | 26.4 / 41.7 | 37.7 / 60.5 |
| RTT 200 ms | actual | 244 / 705 / 750 | 8.2 % | 21.3 / 38.2 | 12.0 / 43.0 |
|  | interp adaptativo | 210 / 260 / 274 | 0.0 % | 25.9 / 42.8 | 40.5 / 67.6 |
|  | interp 100 ms | 214 / 250 / 250 | 0.0 % | 29.1 / 47.5 | 43.7 / 72.5 |
| RTT 250 ms | actual | 246 / 724 / 762 | 10.6 % | 25.6 / 48.1 | 16.8 / 60.1 |
|  | interp adaptativo | 211 / 262 / 281 | 0.0 % | 30.5 / 49.4 | 49.0 / 80.3 |
|  | interp 100 ms | 217 / 250 / 250 | 0.0 % | 33.2 / 53.2 | 51.6 / 84.5 |
| RTT 200 ±80 (ida 100 ±40) | actual | 242 / 676 / 746 | 7.6 % | 22.9 / 43.4 | 14.6 / 49.0 |
|  | interp adaptativo | 201 / 290 / 347 | 0.0 % | 30.2 / 51.3 | 45.0 / 75.8 |
|  | interp 100 ms | 220 / 250 / 252 | 0.0 % | 25.0 / 40.3 | 40.0 / 65.2 |
| RTT 250 ±160 (ida 125 ±80) | actual | 234 / 718 / 757 | 10.3 % | 29.6 / 61.1 | 21.6 / 71.5 |
|  | interp adaptativo | 212 / 263 / 364 | 0.0 % | 33.9 / 57.8 | 52.0 / 88.8 |
|  | interp 100 ms | 229 / 255 / 469 | 0.8 % | 23.8 / 39.8 | 42.3 / 70.7 |
| RTT 250 ±80 + cortes de 300 ms (1 % de mensajes) | actual | 230 / 706 / 757 | 9.9 % | 29.2 / 66.8 | 21.1 / 77.8 |
|  | interp adaptativo | 198 / 300 / 372 | 0.3 % | 35.5 / 63.9 | 53.3 / 94.5 |
|  | interp 100 ms | 211 / 250 / 256 | 0.3 % | 29.4 / 46.7 | 47.5 / 77.8 |
| RTT 200, rival con stick tembloroso | actual | 236 / 674 / 747 | 12.4 % | 25.4 / 38.0 | 14.7 / 39.5 |
|  | interp adaptativo | 206 / 255 / 273 | 0.0 % | 29.5 / 42.4 | 46.0 / 67.0 |
|  | interp 100 ms | 206 / 250 / 250 | 0.0 % | 33.1 / 47.3 | 49.3 / 72.2 |
| RTT 300 ±160, rival con stick tembloroso | actual | 278 / 728 / 761 | 20.2 % | 39.4 / 65.8 | 31.6 / 90.4 |
|  | interp adaptativo | 232 / 265 / 366 | 0.0 % | 46.2 / 64.1 | 70.7 / 100.3 |
|  | interp 100 ms | 236 / 296 / 536 | 1.0 % | 34.1 / 45.8 | 59.8 / 82.2 |

### Tabla 3 — FPS del cliente vs. tasa de datos (RTT 200 ms, mismas condiciones de red; media de 2 corridas)

| FPS del cliente | Estados/s | Estrategia `actual`: % cuadros > 2× | p99 velocidad (px/s) |
|---|---|---|---|
| 60 | 20.0 | 8.7 % | 758 |
| 38 | 20.0 | 7.2 % | 852 |
| 30 | 20.0 | 8.4 % | 729 |

### Tabla 4 — Alternativa intermedia: el rival PREDICHO del juego dibujado con un filtro de 2.º orden (experimento, media de 2 corridas)

| Escenario | Estrategia | Velocidad p99 (px/s) | % cuadros > 2× | Distancia a la verdad cuando llega mi acción media / p95 (px) |
|---|---|---|---|---|
| RTT 200 | actual (hoy) | 758 | 8.7 % | 13.0 / 46.9 |
|  | filtro T = 120 ms | 516 | 0.3 % | 21.6 / 57.7 |
|  | filtro T = 200 ms | 386 | 0.0 % | 31.5 / 63.9 |
|  | interp adaptativo | 274 | 0.0 % | 41.6 / 67.4 |
| RTT 250 | actual (hoy) | 758 | 10.8 % | 17.0 / 59.0 |
|  | filtro T = 120 ms | 572 | 1.7 % | 26.3 / 71.7 |
|  | filtro T = 200 ms | 440 | 0.0 % | 36.0 / 78.1 |
|  | interp adaptativo | 282 | 0.0 % | 49.3 / 80.8 |
| RTT 300 ±160, stick tembloroso | actual (hoy) | 754 | 14.3 % | 29.4 / 86.7 |
|  | filtro T = 120 ms | 631 | 2.9 % | 35.5 / 96.9 |
|  | filtro T = 200 ms | 518 | 0.9 % | 44.9 / 104.4 |
|  | interp adaptativo | 376 | 0.0 % | 66.6 / 99.0 |

### Tabla 5 — Cola de entradas del servidor (cuadros de entrada esperando; 60 ticks/s)

| Escenario | Cola media del jugador B (cuadros) | p95 | Ticks sin entrada (se repite la última) | Cuadros fundidos | Descartados |
|---|---|---|---|---|---|
| RTT 200 | 1.65 | 3.0 | 34 | 0 | 0 |
| RTT 250 | 2.20 | 3.5 | 40 | 0 | 0 |
| RTT 300 ±160, stick tembloroso | 1.65 | 4.0 | 713 | 322 | 0 |

### Tabla 6 — Asimetría PC ↔ celular (A = PC con teclas, B = celular con stick; estrategia `actual`; media de 2 corridas)

| Escenario (ida±jitter, ms) | Quién mira | RTT que mide | % cuadros > 2× | Velocidad p99 | Distancia a la verdad al llegar mi acción media / p95 | Cola de entradas del servidor del jugador B |
|---|---|---|---|---|---|---|
| Ambos 150 ±60 (RTT 300) | PC mira al celular | 318 | 12.7 % | 764 | 27.3 / 89.9 | 1.60 |
| | celular mira a la PC | 326 | 10.0 % | 757 | 21.4 / 79.5 | |
| PC 25 ±3 / celular 150 ±60 | PC mira al celular | 49 | 0.8 % | 522 | 7.7 / 11.8 | 1.68 |
| | celular mira a la PC | 316 | 11.1 % | 759 | 21.3 / 77.5 | |
| PC 25 ±3 / celular 150 ±60, stick tembloroso | PC mira al celular | 49 | 0.6 % | 495 | 8.2 / 12.4 | 1.70 |
| | celular mira a la PC | 308 | 10.8 % | 760 | 21.0 / 76.4 | |
| PC 150 ±60 / celular 25 ±3 (invertido) | PC mira al celular | 314 | 13.6 % | 760 | 27.5 / 88.7 | 1.15 |
| | celular mira a la PC | 50 | 0.3 % | 430 | 4.0 / 7.2 | |

### Tabla 7 — Ritmo IRREGULAR de cuadros del que mira (el jugador A dibuja con cuadros de 20–60 ms, ≈ el Chrome del dueño; RTT 300 ±60 en ambos; media de 2 corridas)

| Escenario | Quién mira | % cuadros > 2× | Velocidad p99 (px/s) | Velocidad máx (px/s) | Distancia a la verdad al llegar mi acción media (px) |
|---|---|---|---|---|---|
| Local (sin red), A con cuadros irregulares | A (PC) mira a B | 0.0 % | 328 | 464 | 8.6 |
|  | B (celular) mira a A | 0.0 % | 260 | 265 | 2.8 |
| RTT 300 ±60, ambos con cuadros regulares (60 FPS) | A (PC) mira a B | 12.2 % | 756 | 1088 | 24.8 |
|  | B (celular) mira a A | 10.3 % | 754 | 1090 | 21.4 |
| RTT 300 ±60, A con cuadros irregulares | A (PC) mira a B | 12.1 % | 912 | 1056 | 25.2 |
|  | B (celular) mira a A | 10.4 % | 756 | 970 | 21.4 |
| RTT 300 ±60, A irregular + stick tembloroso de B | A (PC) mira a B | 13.6 % | 902 | 1022 | 26.7 |
|  | B (celular) mira a A | 12.2 % | 757 | 962 | 23.8 |


### Lectura de las tablas
1. **Tabla 1:** la tasa de datos es de 20 estados/s *siempre*; solo cambian el p95/máx del intervalo (por jitter y cortes). El servidor está ocioso (µs por tick). → **A descartada.**
2. **Tabla 2:** con el diseño actual la frecuencia de saltos crece con el RTT (dosis-respuesta). La interpolación elimina los saltos, pero **aleja lo dibujado de la verdad** (a RTT 200: 41–44 px de media cuando llega mi acción vs 12 del diseño actual) → se pierde precisión para acertar golpes salvo que el servidor compense la latencia (§9).
3. **Tabla 3:** cambiar los FPS regulares no cambia los saltos ni los estados/s → **«FPS ≠ tasa de datos»** y los FPS regulares no son la causa.
4. **Tabla 4:** un filtro solo de presentación sobre el rival predicho baja los saltos de 8,7 % a 0,3 % (T=120 ms) o 0,0 % (T=200 ms) a RTT 200, y de 10,8 % a 1,7 %/0,0 % a RTT 250, a cambio de 8–10 px (T=120) o 18 px (T=200) de desfase medio. Es la única opción intermedia sin tocar la simulación.
5. **Tabla 5:** la cola de entradas del servidor es estable (media 1,65–2,2 cuadros ≈ 27–37 ms), sin descartes → no es causa.
6. **Tabla 6:** **cada jugador ve al rival tan suave como lo permite SU propio RTT**: la PC con RTT 49 ve al celular (RTT 316) con 0,8 % de saltos; el celular con RTT 316 ve a la PC con 11,1 %; invertir los enlaces invierte el resultado. El stick tembloroso aporta poco (≈ +1–2 puntos).
7. **Tabla 7:** los cuadros irregulares del que mira **no cambian la frecuencia** de saltos (12,1 vs 11,9 %) y solo elevan el pico (p99 912 vs 756 px/s, porque un cuadro largo muestra más desplazamiento). Con red local y cuadros irregulares: 0 %.

## 7. Diagnóstico por hipótesis (Parte 1; causas comprobadas vs hipótesis)

| # | Hipótesis | Estado | Prueba |
|---|---|---|---|
| 1 | El servidor actualiza poco (5–7 estados/s) | **Refutada** | Contador defectuoso (`since` incluía el tiempo de lobby); el cliente recibe 20,0/s en todos los escenarios (Tabla 1) y el log de Render dice 20/s |
| 2 | CPU/memoria del servidor saturada, límites de Render gratis (0,1 CPU, reposo a 15 min) | **Refutada** para la suavidad | CPU 1,2–2,3 %, tick 55–94 µs, reloj p99 < 17 ms, 0 tardías. El reposo (arranque en frío ≈ 1 min) afecta al *primer* ingreso, no a la partida en curso |
| 3 | WebSocket/TCP: bloqueo de cabecera por pérdidas | **No medida** | Los proxies del banco no pierden paquetes; con pérdidas reales sería un agravante, no la causa de base |
| 4 | Latencia geográfica | **Comprobada como factor dominante** | dosis-respuesta de la Tabla 2; RTT real 272–340 ms a Ohio |
| 5 | Extrapolación del rival en el cliente (diseño) | **Comprobada como mecanismo** | amplitud p99 ≈ 250+8×60; con interpolación 0–1 % (Tabla 2) |
| 6 | Reconciliación demasiado brusca | **No es la causa única**: el tope fija el *pico* (p99 ≈ 250 + tope×60: 990→750 al pasar de 12 a 8) pero la *frecuencia* depende del RTT y de extrapolar al rival (con interpolación, 0–1 %) | (ver Estado) |
| 7 | FPS bajos / cuadros irregulares del que mira | **Refutada como causa de la frecuencia**; agravante menor del pico | Tablas 3 y 7 |
| 8 | Stick táctil cuantizado oscilando (flapping) | **Parcial**: aporta ≈ +1–2 puntos (Tabla 6); ya mitigado con histéresis en v0.8.6 | (ver Estado) |
| 9 | Cola de entradas del servidor | **Refutada** (Tabla 5) | (ver Estado) |
| 10 | Asimetría PC↔iPhone por el dispositivo | **No reproducida**: en el banco manda el RTT propio del que mira. Posibles explicaciones no medidas: RTT distinto en cada dispositivo (Wi-Fi vs celular), patrón de movimiento de cada jugador, rendimiento del iPhone. Test que lo resuelve: §12 | (ver Estado) |
| 11 | Pérdida de conexión / reanudación | **Refutada** para esto (v0.8.1–.3 corrigieron el bucle 1008; el dueño informó partidas sin desconexiones tras v0.8.3) | (ver Estado) |

## 8. Investigación de servidores alternativos (Parte 3)
**Aviso:** precios y disponibilidad cambian; las cifras marcadas «terceros» no están verificadas contra la página oficial. **No se contrató nada.** El RTT Argentina→São Paulo **no se midió** (estimación general 30–60 ms, sin verificar): medirlo con `ping`/cloudping.info desde la conexión del jugador antes de elegir.

| Proveedor / región | Plan de referencia | Precio mensual | CPU / RAM / transferencia | Fuente y confianza |
|---|---|---|---|---|
| AWS Lightsail, São Paulo (sa-east-1) | plan de US$ 5 | US$ 5 (+ impuestos de Brasil según una guía de terceros) | 512 MB (planes actuales: 2 vCPU), 20 GB SSD; **0,5 TB** de transferencia en São Paulo (la mitad que en otras regiones); exceso ≈ US$ 0,15/GB | Anuncio de AWS (disponible desde 2026-06-12, **confirmar**); límites por guías de terceros |
| Akamai/Linode, São Paulo | Nanode 1 GB | **US$ 7,00** (US$ 0,0105/h) | 1 vCPU, 1 GB, 25 GB; bolsa de transferencia propia; exceso US$ 0,007/GB | **Página oficial regional** (confianza alta) |
| Vultr, São Paulo | 1 vCPU / 1 GB | ≈ US$ 7–8 (2 GB ≈ US$ 18–22) | 1 vCPU / 1 GB | Terceros (la página oficial no lista São Paulo) |
| AWS EC2 sa-east-1 | t4g.micro / t4g.small | ≈ US$ 9,5 / 19,5 (+ almacenamiento y tráfico) | 2 vCPU ARM, 1–2 GB | Terceros, sin verificar |
| Google Cloud southamerica-east1 | e2-micro / e2-small | ≈ US$ 9,7 / 19,4 | 2 vCPU compartidas, 1–2 GB | Terceros, sin verificar |
| Fly.io | shared-cpu-1x 256 MB | ≈ US$ 2,2 (EE. UU.); GRU con recargo ≈ ×1,6 → ≈ US$ 3,1 | 256 MB | Oficial parcial; **Fly anunció consolidar regiones y GRU aparecería mapeada a SJC (fecha sin confirmar)** → riesgo |
| Oracle Cloud (Vinhedo / São Paulo) | Always Free (ARM A1) | US$ 0 si hay capacidad | hasta 4 OCPU / 24 GB | Capacidad en Vinhedo **no confirmada**; el ARM suele estar «sin capacidad»; es un servicio con tarjeta de verificación |
| Argentina (Baehost, baires.host, DonWeb→Network Solutions, otros) | VPS | ≈ US$ 12–16 (Baehost, dato de ago. 2025) | variable | Precios **sin verificar**; menos garantías de disponibilidad/escalado |
| Render | gratis / pagos | gratis; los pagos no reposan | — | **No tiene región en Sudamérica** (Oregon, Ohio, Virginia, Frankfurt, Singapur) |

**Compatibilidad:** el servidor es Node 20 + `ws` sin dependencias nativas; corre en cualquier VPS Linux con `node server/dist/index.cjs` (`npm run build:server`), detrás de un proxy TLS (Caddy/nginx) o con el balanceador del proveedor para `wss://`. Variables: `PORT`, `ALLOWED_ORIGINS`, `SUPABASE_*` (la clave secreta solo en el entorno del servidor). Un solo proceso soporta ≈ decenas de partidas (≈ 2 % de un núcleo por partida; ver `docs/LOAD_TEST_v0.8.txt`).
**Recomendación (a decidir por el dueño; no ejecutada):** probar primero **Akamai/Linode São Paulo (US$ 7, precio oficial)** o **Lightsail São Paulo (US$ 5)** con un VPS de 1 GB y medir el RTT real de ambos jugadores durante 1–2 días (se paga por hora y se destruye). Si el RTT medido a São Paulo es ≤ 100 ms, la Tabla 2 predice ≈ 2,4 % de cuadros con saltos (vs ≈ 10–15 % hoy) y ≤ 0,2 % a RTT ≤ 50. **Importante:** cada jugador ve al rival según SU RTT (Tabla 6), así que todos los jugadores deben quedar cerca del servidor; un jugador en Argentina y otro en Europa seguirá teniendo uno de los dos con RTT alto.

## 9. Evaluación de arquitectura (Parte 4): arreglar vs reconstruir
**Qué tecnologías se consideraron y por qué no resuelven la causa:**
- **Colyseus / Nakama / Socket.IO / otros frameworks de salas:** aportan salas, matchmaking y sincronización de estado, pero (a) viajan sobre WebSocket/TCP igual que hoy, así que no cambian el RTT ni el bloqueo de cabecera; (b) su sincronización por defecto es *estado + interpolación*, que daría la suavidad de la columna «interp» de la Tabla 2 pero con la pérdida de precisión de golpe que allí se ve, salvo que se agregue compensación de latencia en el servidor (algo que habría que escribir igual); (c) obligarían a reescribir `hub`/`host`/`client`, reimplementar cuentas/ranking/economía (hoy en Supabase con RLS) y re-validar seguridad; (d) Colyseus Cloud y Nakama gestionado son servicios de pago. **Conclusión:** no aportan nada que no se pueda hacer en `src/net` + `server/host.ts` y no atacan la causa (latencia + dibujo del rival).
- **WebRTC (DataChannels no fiables):** solo quita el bloqueo de cabecera con **pérdida de paquetes**; en el banco (sin pérdida) no es la causa. Requiere señalización y TURN (costo). No recomendado ahora.
- **Reconstruir solo la capa de sincronización (sin tocar combate/personajes/UI/cuentas):** viable porque `src/sim` es determinista y desacoplada. Opciones, de menor a mayor esfuerzo/riesgo:
  1. **Filtro de presentación del rival** (solo dibujado; la simulación, el servidor y los golpes no cambian). Medido: saltos 8,7→0,3 % a RTT 200 con T=120 ms (Tabla 4). Esfuerzo: pequeño; reversible con un interruptor.
  2. **Interpolación del rival + compensación de latencia en el servidor** (el servidor «rebobina» ≈ RTT/2 + retraso de interpolación al evaluar golpes del jugador que ataca). Saltos ≈ 0 %, pero cambia reglas de acierto, requiere historial de estados en `host.ts` y pruebas de equidad (quién gana un cruce de golpes). Esfuerzo: medio-alto.
  3. **Rollback netcode (estilo GGPO):** aprovecha el determinismo (ya existe `importState` + re-simulación). Mejor sensación, pero cambia el protocolo de autoridad (peer predicho con reversiones visibles de golpes), difícil de hacer seguro/anti-trampa con servidor autoritativo. Esfuerzo: alto. Solo a largo plazo.
- **No se justifica reconstruir todo.** El cuello de botella no es el motor de red sino la distancia al servidor y la forma de dibujar al rival.

## 10. Solución recomendada, alternativas y cómo validarla
**Recomendación (en este orden, ambas independientes):**
1. **Reducir el RTT:** desplegar el mismo servidor (sin cambios de código) en São Paulo con un VPS barato (§8) tras medir el RTT real de los jugadores. Es el único cambio que además mejora la *precisión* (la distancia a la verdad también baja con el RTT).
2. **Filtro de presentación para el rival (beta):** filtro crítico de 2.º orden con T ≈ 120 ms sobre la posición dibujada del rival (no sobre la simulación), activo solo online y con interruptor. Debe validarse con partidas reales de 2 jugadores antes de dejarlo por defecto; riesgo conocido: lo dibujado queda algo más atrás de lo que el servidor «cree» (medido: +8 px de media cuando llega mi acción a RTT 200 con T=120 ms; +18 px con T=200 ms).
**Alternativas:** interpolación + compensación de latencia (medio-alto esfuerzo, mejor suavidad); rollback (largo plazo); mantener el diseño actual y documentar que por encima de RTT ≈ 150 ms se verán saltos.
**No hacer:** más ajustes de `tau`, `maxStep`, `snapshotEvery` (subir a 30 Hz se evaluó y se descartó como valor por defecto en v0.8.5, ver `docs/FLUIDEZ_V08_5.md`; los estados/s no limitan hoy: son 20,0/s estables), ni bajar la calidad gráfica.
**Esta auditoría NO implementó ninguno de los dos cambios en el juego**: se necesita autorización del dueño (el 2.º cambia código del cliente; el 1.º implica contratar un servicio).

## 11. Incertidumbres y la prueba que resolvería cada una
| Incertidumbre | Prueba que la resuelve |
|---|---|
| RTT real Argentina→São Paulo y de cada dispositivo | `ping`/cloudping.info desde la PC y desde el iPhone (por Wi-Fi y por datos móviles); anotar RTT medio y p95 |
| ¿Por qué la PC ve saltos del iPhone pero no al revés? | Partida real con `?netdebug=1` en AMBOS dispositivos al mismo tiempo; capturar RTT, jitter de llegada, FPS y p95 de cuadro, error del rival y «saltos secos» de cada uno. Repetir intercambiando quién mueve (el iPhone con teclado/otro, la PC con stick táctil emulado). Si el RTT del lado que ve saltos es mayor, queda explicado por la Tabla 6 |
| Efecto real de Render (proxy, 0,1 CPU, pausas del anfitrión) en la fluidez | Mismo `netdebug=1` + la nueva línea del log de Render `estados enviados X/s por jugador` y `omitidos por cola` durante una partida completa |
| Pérdida de paquetes en redes móviles | Medir con una captura del navegador (`netdebug`: salto entre estados > 200 ms) y, de ser frecuente, evaluar WebRTC |
| Percepción humana del filtro (T = 120 vs 200) | Partida real A/B ciega con dos compilaciones en `beta/` |
| FPS reales con GPU | Perfil en el celular real (`netperf.py` no tiene GPU) |

## 12. Procedimiento de medición del dueño (sin código nuevo)
1. Abrir la beta con `?netdebug=1` en los dos dispositivos; jugar 2–3 minutos con movimiento continuo; anotar la línea del panel.
2. En Render → Logs, copiar las líneas `estados enviados` y las de reloj/CPU de esos minutos.
3. Ejecutar `ping`/cloudping hacia São Paulo y hacia Ohio desde cada dispositivo.
(No se agregó ninguna herramienta que simule el origen del navegador: eso debilitaría la validación de `ALLOWED_ORIGINS`.)

## 13. Reproducir las mediciones
```bash
npm ci
# un escenario: <msIda> <jitterMs> [segundos] [stallPct] [stallMs]   (RTT ≈ 2 × msIda); salida JSON con JSON=1
JSON=1 npx tsx tests/netaudit.ts 100 40 25
# variables: ASIM="idaA,jitA,idaB,jitB" · INPUT=normal|wobble · INPUT_A=keys|stick · FPS=60|38|30 · FRAMEJ=A|B|AB · SNAPSHOT_EVERY=3 · TAG=nombre
ASIM=150,60,150,60 INPUT_A=stick FRAMEJ=A JSON=1 npx tsx tests/netaudit.ts 0 0 25
npm run typecheck && npm test            # 296/296
npm run build:server && npm run build    # artefactos (el HTML sale de online.config.json; ver online.config.example.json)
python3 -I tests/browser/online.py       # 2 clientes Chromium contra el servidor local (38 comprobaciones)
```
Resultados de la última batería completa (v0.8.6): tsc limpio · 296/296 · online 38 · accounts 32 · webkit_online 12 · keyboard 31 · touch 61 · teams 46. Esta auditoría no modificó código del juego ni del servidor.

## 14. Reglas y seguridad (se deben respetar al continuar)
- No publicar en la rama principal ni sobrescribir la versión estable; el `index.html` raíz de GitHub Pages debe seguir idéntico a v0.7 (blob `6c66893c…`). Pruebas de usuario solo en `beta/` con `scripts/deploy-pages-beta.sh`.
- Sin secretos en el repositorio: `SUPABASE_SECRET_KEY` solo en variables de Render; el HTML no debe contener `sb_secret_` ni `service_role`. Este paquete reemplaza la configuración pública por `online.config.example.json`.
- No debilitar validaciones: límites de tasa, tiras, validadores de mensajes, comprobación de origen (`ALLOWED_ORIGINS`).
- Solo Render + Supabase en plan gratuito; nada de planes de pago ni datos de facturación sin autorización expresa. Los audios de Pixabay nunca se versionan.
- No bajar la calidad gráfica para disimular problemas de sincronización; no declarar resuelto sin pruebas suficientes.

## 15. Estructura del paquete
`src/` (sim, net, game, meta, shop, i18n) · `server/` · `tests/` (unitarias, banco `netaudit.ts`, navegador) · `scripts/` · `supabase/migrations/` · `docs/` (ONLINE_V08, FLUIDEZ_V08_4/5/6, LOAD_TEST, TEST_RESULTS_v0.8, `auditoria_datos/`) · `render.yaml` · `.env.example` · `package.json` + `package-lock.json` (dependencias) · `online.config.example.json` · `AUDITORIA_MULTIJUGADOR.md` (este archivo). El paquete «completo» agrega `assets/sprites` para poder compilar el juego; el «liviano» solo contiene código y documentos.
