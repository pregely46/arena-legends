# Fluidez online, segunda vuelta (v0.8.5) — medida

Continúa `docs/FLUIDEZ_V08_4.md`. Mismas reglas: sin funciones nuevas, sin servidor de pago, sin tocar claves ni validaciones/límites de seguridad. Todo se midió en el **mismo banco** que v0.8.4: `tests/netperf.ts` (servidor real en el proceso + proxy de latencia + dos `OnlineRunner` con el cliente de red, el predictor y la entrada de un stick analógico «humano»), 25 s por escenario, 2 repeticiones. «Antes» = v0.8.4 (`29c8b40`); «después» = v0.8.5.

> Todo es de **laboratorio** (sin iPhone, sin GPU, sin Render real). Los números sirven para comparar versiones, no para prometer una sensación.

## Qué cambió

1. **Rival: extrapolación guiada por su última entrada + relé.** El predictor ya seguía al rival con su última entrada conocida; el límite era que esa entrada llegaba con el estado (cada 50 ms, +RTT/2). Ahora el servidor reenvía **al instante** la entrada más nueva aceptada del rival (`pin`, negociado con `hello.caps` bit 1; solo cuando cambia de verdad: dirección, ataque básico / libre o apuntado libre > 40 px). El cliente la aplica (`Predictor.onPeerInput`) y la «más nueva gana» frente a la que traiga el siguiente estado. La corrección sigue siendo continua. Los clientes/servidores sin el bit siguen funcionando igual (probado).
2. **Jugador local.** Revisado y probado, sin cambios de comportamiento necesarios: el movimiento local se aplica en el **mismo paso** en que se pulsa (no espera al servidor); la predicción usa la misma trama cuantizada a 8 direcciones que se envía (`unpackInput(frame)`; prueba: stick 0,71/−0,38 ≡ 1/0 con tramas idénticas en el buzón). La reconciliación (importar estado + repetir tramas sin confirmar) absorbe el error de forma continua (v0.8.4). El retraso visual que queda por diseño es ≤ 1 paso de simulación (interpolación `alpha`).
3. **Ventana de corrección adaptativa** (el juego no interpola entidades: predice; el «buffer» equivalente es la ventana de absorción del error). `tau = clamp(tauMin + 1,5 ms⁄ms · jitter, tauMin, tauMax)` = 25–70 ms con el jitter vivo (intervalo entre estados y RTT, EWMA); con < 10 muestras usa la base de 45 ms. Con red calma corrige más rápido; con jitter, más suave. Tope bajo, para no añadir retraso.
4. **30 Hz (`SNAPSHOT_EVERY=2`) probado con estado compacto: NO es el valor por defecto.** Ver tabla: ganancia marginal y solo en un escenario, a +50 % de ancho de banda. Sigue siendo opción con la variable de entorno de Render `SNAPSHOT_EVERY=2`.
5. **Bucle del servidor.** Calendario absoluto con reloj monótono (`next += 1000/60`): tras un pico no se acumula atraso (recupera hasta 8 pasos; si el atraso supera 250 ms, re-sincroniza y lo cuenta). Los estados ya **no son trabajo extra dentro del mismo paso**: cada paso solo marca «estado pendiente» y se envía **uno** por pasada, después de simular (si hubo varios pasos de recuperación se envía solo el más nuevo; los anteriores ya eran viejos). Las partidas se escalonan (`hostSeq % snapshotEvery`) para que no envíen todas en el mismo paso. La línea de log `reloj …` incluye `resincronizaciones`.
6. **Cliente táctil (costo por cuadro).** Auditado con el perfilador de Chromium (CDP) y estrangulamiento de CPU. Lo más caro de JS no eran las lógicas sino las **formas de `Graphics` que Phaser vuelve a teselar en cada cuadro** aunque no cambien (cientos de comandos). Dos arreglos que **no cambian el aspecto** (verificado con capturas lado a lado):
   - `TeamMarks`: el anillo bajo los pies (≈400 comandos × 2 luchadores) se genera **una vez como textura** (`generateTexture`, reutilizada entre partidas).
   - `Hud`: la placa central, los fondos/marcos/marcas de las barras y el subrayado de equipo se dibujan **una vez** (`back`/`front`); por cuadro solo se redibuja el relleno.
   No se tocó DPR (el lienzo es fijo de 1280×720, escalado `FIT`; no hay multiplicador de DPR que limitar) ni la cantidad de partículas (ya escalan con el ajuste de calidad/efectos).
7. **Peso del HTML (34,76 MB).** Medido: `gzip -6` → 24,66 MB (−29 %); brotli q5 → 24,35 MB (−30 %). **No se aplicó ninguna división**: ver «Carga» abajo.
8. **`?netdebug=1`**: panel de varias líneas (arriba a la izquierda): versión (`arena-build`), FPS, tiempo de cuadro p50/p95/p99 y de lógica, RTT con jitter de RTT y de estados, estados/s, edad del estado p95, KB/s, error del rival y del propio (media/p95), correcciones px/s y mayor paso. Una captura basta para diagnosticar.

## Antes / después (rival, mismo banco)

Error de posición del rival en pantalla vs. la verdad del servidor (media / p95 / máx., px), correcciones visibles (px/s), edad del estado al dibujar (p95, ms), ancho de banda por jugador. Latencia emulada de ida y vuelta ≈ 220 ms.

| Escenario | Versión | Error rival media / p95 / máx | Correc. px/s | Edad p95 | KB/s |
|---|---|---|---|---|---|
| a) 220 ms ±25 | v0.8.4 | 8,4 / 60 / 126 | 86 | 68 | 12,1 |
| | **v0.8.5 (20 Hz)** | **6,4 / 48,7 / 109** | **72** | 68 | 12,2 |
| | v0.8.5 con 30 Hz | 5,4 / 48,2 / 113 | 68 | 54 | 18,2 |
| b) 220 ms ±60 | v0.8.4 | 11,1 / 68 / 155 | 122 | 96 | — |
| | **v0.8.5 (20 Hz)** | **9,2 / 56 / 128** | **95** | 96 | — |
| | v0.8.5 con 30 Hz | 9,4 / 63 / 129 | 103 | 84 | — |
| c) ±25 + cortes de 400 ms | v0.8.4 | 10,3 / 71 / 223 (corte seco) | 99 | 104 | — |
| | **v0.8.5 (20 Hz)** | **7,8 / 51 / 120** (sin corte seco) | **84** | 73 | — |
| | v0.8.5 con 30 Hz | 8,4 / 54 / 121 | — | 122 | — |

- **Aislando el relé `pin`** (misma configuración, solo cambia `caps` 1 → 3): error medio 8,7 → 6,6, p95 67 → 51,5, correcciones 83 → 67 px/s, con el mismo ancho de banda (12,1 → 12,17 KB/s).
- **Mayor paso de corrección por cuadro:** 12 px (tope; v0.8.4: 10 px). Se probaron variantes (tope 8: error medio 7,8; tope 14: 5,9 con saltos de 14); se dejó 12 como compromiso.
- **30 Hz:** mejora real solo en (a) (edad −14 ms, error medio −1 px); en (b) y (c) no mejora, y cuesta +50 % de ancho de banda. Por eso el valor por defecto sigue en 3 (20 Hz).

## CPU del servidor y 30 Hz (`tests/load.ts`, con y sin CPU emulada)

Emulación de ≈0,1 CPU (SIGSTOP/SIGCONT en ciclos de 100 ms, 10 % y 6 %), 2 y 4 jugadores, 20 s, 110 ms ±25:

- **60 ticks/s sostenidos en las 8 corridas** (59,5–59,8) y CPU del proceso 1,9–2,6 % de un núcleo (v0.8.4: 1,8–3,1 %). El 30 Hz no degrada el tick de 60 Hz.
- Sin freno (2 jugadores, 15 s): 20 Hz → 21,7 KB/s y 760 estados; 30 Hz → 31,3 KB/s y 1142 estados (la carga de `load.ts` usa clientes sin el bit compacto; con compacto ver el banco de arriba: 12,2 → 18,2 KB/s).
- **Observación honesta:** con la CPU estrangulada, el bucle ahora **coalesce** (cuando recupera pasos atrasados manda solo el estado más nuevo), así que 20 y 30 Hz transmiten ≈ lo mismo (≈12–14 KB/s por jugador): bajo estrangulamiento la tasa útil la fija la ventana de CPU, no `SNAPSHOT_EVERY`. En v0.8.4 cada paso encolaba su estado y en ráfaga salían varios ya viejos juntos (mismo ancho de banda gastado en datos obsoletos).

## Carga (peso del HTML) — análisis, sin cambios

- `dist/index.html` = 34.759.791 B: sprites WebP en base64 ≈ 24,2 MB (≈ 18,1 MB binarios), audio mp3 ≈ 5,5 MB + wav ≈ 2,3 MB (base64), JS ≈ 2,8 MB.
- **Audio:** los 3 archivos de Pixabay **no pueden versionarse** (regla del proyecto: solo viven incrustados en el HTML). Separarlos exigiría subirlos al repositorio/Pages. No se hace.
- **Sprites en archivos aparte:** requeriría cambiar `spritePacks`/`build.cjs` (carga por `fetch` y fallo si falta) y publicar muchos archivos en `beta/`. Beneficio principal: que un redespliegue no invalide la caché de los atlas. No es una mejora segura de aplicar en esta ronda sin tocar el cargador del juego → **no aplicada**.
- **Compresión:** gzip/brotli bajan ≈ 30 %. Es el servidor de Pages quien decide; no se pudo medir qué codificación entrega a un navegador real (el host `pregely46.github.io` está bloqueado en este entorno). **Primera carga y recarga: no medidas**; solo el tamaño comprimido teórico. La recarga ya se beneficia de `ETag/304` si el archivo no cambió.

## Perfil del cliente (PROXY, no es un iPhone)

Chromium + SwiftShader (render por software) + `Emulation.setCPUThrottlingRate`, 12 s de combate duelo con entrada continua, `tests/browser/profile.py` (CDP Profiler + HeapProfiler de muestreo). Con render por software el dibujado no es representativo; se mide el **JS por cuadro** (lógica + comandos de dibujo de Phaser) y la memoria asignada. Ruido entre repeticiones del **mismo** código: el «antes» a ×4 dio 19,1 ms en una corrida y 25,4 ms en otra (el entorno comparte CPU), así que el tiempo de JS **no** distingue la mejora; la **asignación** (1.620 / 1.604 / 1.605 KB en tres corridas del «antes») sí es estable:

| | JS/cuadro medio (p95) a ×4 | a ×6 | Asignado por cuadro | Comandos de Graphics por cuadro |
|---|---|---|---|---|
| Antes (v0.8.4) | 25,4 ms (37,6) | 37,0 ms (56,9) | **1.604 KB** | 2.953 |
| Después (v0.8.5) | 22,2 ms (33,7) | 34,9 ms (54,5) | **1.194 KB** | 2.129 |

La asignación baja −26 % y los comandos de Graphics −28 % (medida estable). El tiempo de JS por cuadro salió menor (−12 % en ×4, −6 % en ×6) pero **está dentro del ruido** de las repeticiones: no lo declaro como mejora medida. **Esto no es un FPS ni dato de iPhone.** Sigue siendo caro: la teselación de las formas dinámicas (HUD de relleno, joystick/botones táctiles, indicadores) y el render por software.

## No medido / límites físicos

- **No medido:** FPS y tiempo de cuadro reales en iPhone/Android, red móvil real, CPU real de Render, primera carga/recarga reales en Pages, sensación de manejo.
- **Límite físico:** el ping desde Argentina al servidor de Render (Ohio) ronda 200–250 ms de ida y vuelta; ninguna técnica de cliente lo baja. Lo que se puede hacer (y se hizo) es que el rival no parezca atrasado más de lo que obliga ese ping y que las correcciones sean continuas. El arranque en frío de Render Free (~1 min) y la región fija en el plan gratuito tampoco se pueden mejorar sin pagar.
- **Despliegue:** el servidor (relé `pin`, bucle nuevo) requiere que Render se redespliegue desde la rama; los clientes viejos siguen funcionando (negociación por `caps`).
