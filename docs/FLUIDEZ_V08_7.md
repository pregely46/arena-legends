# v0.8.7 — Filtro visual experimental del rival, banco corregido y combate real

Estado: **experimental, apagado por defecto** (estrategia A = sistema actual). Se elige con `?suav=` en la URL, sin republicar. Publicado únicamente en `beta/`.

## 1. Resumen

| Pregunta | Respuesta medida |
|---|---|
| ¿Estaba mal el banco? | Sí: `Bot` y `OnlineRunner` procesaban cada estado dos veces. Se corrigió (`Bot.detach()`) y se verificó que cada estado se procesa **una** vez (0 duplicados en 1200 estados por escenario). Repetidos los 6 escenarios representativos, las diferencias fueron de −1,1 a +0,9 puntos porcentuales: **las conclusiones de la auditoría no cambian** (§2). |
| ¿Elimina los saltos el filtro? | Los reduce mucho, no a cero: con RTT 250–300 en combate real el % de cuadros con salto espurio baja de 19–28 % (A) a 2,6–5,3 % (B, 120 ms) y 1,6–3,0 % (C, 200 ms); en Ruinas junto a la columna queda en ≈ 11–12 % (promedio con una corrida atípica; repetida, B 1–5 %, ver §6) (§6, Tabla C1). |
| ¿Cuesta precisión? | Sí, y depende del RTT. A RTT 250 la suma de falsos positivos + falsos negativos de los golpes cuerpo a cuerpo es **parecida** con B (Guerrero 25 → 29 de 252; Santuario 31 → 36 de 223; Ruinas 54 → 57 de 197; con cuadros irregulares 32 → 40 de 247) y mejor o igual con C solo con jitter alto (45 → 50 B / 42 C de 228); la distancia entre lo dibujado y la verdad del servidor cuando llega mi acción sube **+5–9 px (B)** y **+8–15 px (C)**; el contacto visual de los proyectiles empeora claramente (65 % → 31 % B / 27 % C en Mago vs Arquero) (§6, Tablas C2–C3). **A RTT 100 el filtro cambia poco la precisión (7 → 10 → 14 errores de 255) y casi no hace falta** (saltos 5,9 % → 0,7 %) (§6). |
| ¿Se habilita para clasificatorias? | **No.** Por defecto todos usan A; B/C solo con `?suav=` explícito. Falta la prueba humana (§8). |
| ¿Qué se probó que NO funciona del todo? | C (200 ms) agrega poca suavidad extra respecto de B (1,6–3,0 % vs 2,6–5,3 %) y cuesta más distancia a la verdad y más arrastre tras habilidades (hasta 84 px) → no se recomienda. El contacto visual de los **proyectiles** empeora con ambos filtros y no se resolvió. |

**Recomendación provisional:** si el dueño percibe que B se ve mejor a RTT ≈ 250–300, el candidato es **B (120 ms) activado solo cuando el RTT medido sea alto (≳ 180 ms)**; con RTT bajo, A. Esa variante adaptativa **no está implementada** (pedido de v0.8.7: A/B/C fijos); los datos que la justifican están en la Tabla C1/C2 (fila RTT 100).

## 2. Banco de pruebas corregido

**Defecto (confirmado):** `tests/netaudit.ts` crea `Bot` (que se suscribe a los mensajes de red en su constructor) y después `OnlineRunner` sobre el **mismo** `Predictor`. `Bot.stop()` solo detenía el temporizador, no la suscripción: cada `snap` ejecutaba `onSnapshot()` dos veces (y cada `pin`, `onPeerInput()` dos veces; este último es idempotente por `peerSeq`).
**Qué hacía el segundo `onSnapshot`:** reimportaba el mismo estado, recalculaba el mismo error contra una posición «visible» ya corregida (`resid` se *sobrescribe*, no suma) y duplicaba muestras de métricas. El efecto esperable era pequeño, pero afectaba la ventana adaptativa (`gapJitter` recibía intervalos ≈ 0 ms) y el conteo de reproducciones.
**Corrección:** `Bot.detach()` (tests/helpers/onlineBot.ts) cancela la suscripción; `netaudit.ts` y `netcombat.ts` lo llaman antes de crear el `OnlineRunner`. El banco además **envuelve `onSnapshot`** y cuenta cuántas veces se procesa cada `(k, pausedFor)`: el resultado se imprime como `estadosProcesadosDuplicados` (0) y `estadosProcesados`.
**Sobre `m.k == lastK`:** `Predictor.onSnapshot` descarta `m.k < lastK` pero no `m.k === lastK`, y **no se cambió a `<=`** a propósito: con la partida en pausa el servidor no avanza el tick y repite el mismo `k` con `pausedFor` distinto; descartar esos estados rompería la pausa y la reanudación. En el juego real cada mensaje se entrega una sola vez (un único suscriptor del `Predictor`: `OnlineRunner`), así que el defecto era solo del banco.

Re-medición (6 escenarios representativos × 2 corridas de 25 s; «antes» = datos de la auditoría con el banco defectuoso):

| Escenario | Quién mira | Antes (banco con doble suscripción): % >2× / p99 / dist. al llegar mi acción | Después (corregido): % >2× / p99 / dist. | Diferencia en % >2× |
|---|---|---|---|---|
| RTT 200 (ida 100) | PC mira al celular | 8.2 % / 750 / 12.0 | 8.1 % / 746 / 12.4 | -0.1 pts |
|  | celular mira a la PC | (sólo se midió A) | 7.0 % / 748 / 10.5 | — |
| RTT 250 (ida 125) | PC mira al celular | 10.6 % / 762 / 16.8 | 10.8 % / 754 / 17.3 | +0.2 pts |
|  | celular mira a la PC | (sólo se midió A) | 9.1 % / 753 / 14.6 | — |
| RTT 250 ±160 (ida 125 ±80) | PC mira al celular | 10.3 % / 757 / 21.6 | 10.9 % / 754 / 22.8 | +0.6 pts |
|  | celular mira a la PC | (sólo se midió A) | 9.1 % / 751 / 18.4 | — |
| RTT 300 ±160, stick tembloroso | PC mira al celular | 20.2 % / 761 / 31.6 | 19.1 % / 755 / 31.5 | -1.1 pts |
|  | celular mira a la PC | (sólo se midió A) | 11.2 % / 754 / 23.4 | — |
| Ambos 150 ±60 (RTT 300) | PC mira al celular | 12.7 % / 764 / 27.3 | 13.1 % / 757 / 25.6 | +0.4 pts |
|  | celular mira a la PC | 10.0 % / 757 / 21.4 | 10.9 % / 754 / 21.3 | +0.9 pts |
| PC 25 / celular 150 ±60 | PC mira al celular | 1.1 % / 549 / 7.1 | 0.4 % / 462 / 5.1 | -0.7 pts |
|  | celular mira a la PC | 11.4 % / 758 / 21.6 | 11.4 % / 760 / 22.2 | +0.0 pts |

Conclusión: las diferencias están dentro del ruido entre corridas (≤ 1,1 puntos) y no cambian ninguna conclusión de `AUDITORIA_MULTIJUGADOR.md`. Quedan dos observaciones nuevas del banco corregido: ahora se miden los **dos** espectadores en todos los escenarios (antes algunos formatos solo medían uno) y la asimetría por RTT propio se mantiene (PC con RTT 49 ve 0,4 % de saltos; el celular con RTT 316, 11,4 %). Datos: `docs/auditoria_datos/audit5_corregido/`.

## 3. El filtro visual (`src/net/viewfilter.ts`)
Filtro crítico de 2.º orden (SmoothDamp, sin rebote, velocidad continua), constante de tiempo T: A = 0 (sin filtro), B = 0,12 s, C = 0,2 s. **Solo cambia la posición con la que se DIBUJA al rival**; el estado vive en `PeerViewFilter`, separado de `Match` y del `Predictor`.

| Requisito | Cómo se cumple |
|---|---|
| Solo la representación visual del rival, solo online | `FightScene` crea el filtro únicamente con `d.online` y estrategia ≠ A, y lo aplica solo al luchador 1 de la vista (el rival). Offline no cambia (`peerF = null`, desplazamientos 0). |
| Controles y respuesta del jugador local intactos | El luchador 0 nunca se filtra; la entrada y el `Predictor` no se tocan (prueba de navegador: desplazamiento del jugador local = 0 en todas las muestras). |
| Posiciones autoritativas del servidor intactas | El filtro solo lee la posición ya interpolada del rival predicho y devuelve otra para dibujar. |
| Alcances, daño, colisiones y reglas | Nada de `src/sim` cambió. Los golpes, proyectiles y colisiones siguen usando la posición **simulada** (ver riesgos de §5). |
| Personaje, sombra, objetivo, nombre, anillo y efectos sincronizados | `viewState` entrega `x,y` filtrados a `FighterView.update` (cuerpo, sombra, estelas) y a `TeamMarks.update` (anillo, nombre). El indicador de objetivo (`drawTarget`), la transparencia de columnas, el polvo/estelas de carrera (`ambientFx`), los números de daño y los efectos de eventos sobre el rival (`hit`, `projHit`, `swing`, `cast`, `dash`, `roll`, `channel`…) usan el desplazamiento `off[1]` = (dibujado − predicho), de modo que **salen donde se ve al rival**. Los proyectiles en vuelo siguen la trayectoria simulada (limitación conocida, ver §6 y §7). |
| Sin atravesar paredes ni columnas | Tras filtrar, la salida se empuja fuera de paredes y columnas con la misma `resolveStatic` de la simulación (dos pasadas); si no hay solución (bolsillo entre una columna y la pared) se dibuja la posición simulada. Prueba unitaria en las 3 arenas. |
| Teletransportes | Un salto del destino > 110 px entre dos actualizaciones reinicia el filtro: el teletransporte se ve instantáneo, sin estela de arrastre. |
| Cargas, esquivas, saltos | Mientras el rival tiene `dash` activo el filtro sigue pero con T = 50 ms (`FAST_T`): sin tirón al empezar (un reinicio duro daba un salto de hasta ≈ 30–50 px, descubierto en la primera tanda del banco y corregido antes de las medidas finales) y sin arrastre al terminar. Como **las habilidades del rival no se predicen** (llegan con el estado del servidor, ver §5), `FightScene` avisa al filtro (`notifyDisplacement`) cuando llega un evento `dash`/`roll`/`blink` del rival y durante 0,45 s usa la constante corta (una primera medición sin este aviso mostró retrasos de 55–70 px tras esas habilidades). |
| Aturdimientos, empujes | Son movimiento normal de la simulación: el filtro los sigue con su retraso normal (acotado). |
| Retraso acotado | `maxLag = max(70 px, 420·T)`: nunca se dibuja al rival más lejos que eso de su posición predicha. |
| Muerte, fin de partida, pausa | Modo `snap`: se dibuja exactamente la posición simulada (la pose final no queda desfasada). |
| Reconexiones | `OnlineRunner.epoch` sube en cada `resumed`; `FightScene` reinicia el filtro al verlo. Verificado en navegador (época y reinicios aumentan; tras reconectar lo dibujado vuelve junto a lo predicho). |
| Cuadros irregulares / pestaña en segundo plano | `dt` se limita a 0,1 s; prueba unitaria: el recorrido con cuadros de 16–60 ms difiere < 25 px del de 60 FPS. |

## 4. Selector A/B/C (sin republicar)
Añadí a la URL de la beta el parámetro `suav`:

| URL | Estrategia |
|---|---|
| `…/beta/` o `…/beta/?suav=a` | **A** — sistema actual (sin filtro) |
| `…/beta/?suav=b` | **B** — filtro de 2.º orden de 120 ms |
| `…/beta/?suav=c` | **C** — filtro de 200 ms |
Cada jugador elige la suya en su propio dispositivo (el filtro es solo visual: no hace falta que coincidan). Se puede combinar con `&netdebug=1`: el panel muestra «suavizado rival: B filtro 120 ms · reinicios N», y el indicador de latencia añade « · B» o « · C». No se guarda en el dispositivo: cada enlace decide. Comparación sugerida: tres pestañas/dispositivos con el mismo rival, mismas condiciones, rotando la estrategia.
**Clasificatorias:** el valor por defecto es A para todos; B/C solo si alguien agrega `?suav=` a mano. No hay interruptor en Ajustes (decisión: experimental, sin textos nuevos en 6 idiomas).

## 5. Separación simulación / presentación — riesgos del diseño actual (sin reconstruir el predictor)
`Predictor.absorb()` (src/net/predict.ts) mueve `f.x, f.y, f.px, f.py` **del `Match` predictivo** (de ambos luchadores) hacia el estado corregido con un tope por paso, y `onSnapshot()` vuelve a escribir las posiciones visibles anteriores (`f.x = b.x` …) tras importar el estado del servidor y re-aplicar las tramas pendientes. Es la **reconciliación existente**; el filtro nuevo es **otra capa distinta** que actúa después y no escribe nada en el `Match`. Consecuencias del diseño actual:

1. **Una sola posición para dos usos.** Esas mismas coordenadas alimentan (a) el dibujado y (b) las pruebas de golpe/proyectil/columna del `Match` del cliente. Mientras queda error residual (típicamente 10–50 px, hasta 220), los eventos que el cliente *predice* (efectos, sonidos, números de daño, `swing.n`) se calculan sobre posiciones intermedias entre la vieja y la autoritativa; no sobre el estado exacto del servidor. El servidor decide el daño de todos modos, pero el cliente puede mostrar un golpe que no ocurre o no mostrar uno que sí (medido en §6: la simulación del cliente coincide con el servidor en el 83–85 % de los golpes cuerpo a cuerpo a RTT 250 y 96 % a RTT 100).
2. **No acumula.** Cada estado (cada 50 ms) reimporta el estado exacto y rehace los pasos: la divergencia se corrige sola; no es un error que crezca.
3. **Sin colisión durante el deslizamiento.** `absorb()` mueve posiciones sin pasar por `resolveStatic`: una mezcla de dos posiciones válidas puede quedar dentro de una columna hasta el siguiente paso, que lo empuja (posible microtirón junto a columnas).
4. **Incluye al jugador local.** Tras un empuje, colisión o habilidad mal predicha el propio personaje también se «desliza» hacia su posición corregida (≤ 8 px por paso). Es intencional (evita saltos propios), pero significa que el jugador local no se dibuja siempre en su posición exacta.
5. **No se puede aplicar un suavizado visual distinto al del hit-test** sin separar los estados. Por eso el filtro nuevo vive aparte: lo dibujado del rival se retrasa respecto de lo que usa el hit-test (separación media medida: B 18–35 px, C 24–51 px; Tabla C1), con las consecuencias de §6.
6. **Las habilidades del rival no se predicen.** `heldOf()` conserva el movimiento y el ataque básico sostenido del rival pero **vacía `press` y `lockToggle`**: sus habilidades (cargas, teletransportes, rodadas, hechizos) aparecen en el cliente recién cuando llega el estado del servidor (≥ una ida después), como evento «tardío» y con la posición ya importada. El banco lo confirma (ningún evento `dash`/`blink`/`roll` del rival sale de `step`; todos llegan por `onSnapshot`). Esto es correcto para la seguridad (el rival no puede forzarte a ver efectos inventados) pero explica parte de los saltos y de los eventos tardíos.
7. **Determinismo del cliente:** el `Match` del cliente ya no es una réplica determinista del servidor (es una réplica corregida). Nada del cliente depende de ello (solo se usa para predecir/mostrar), pero cualquier prueba nueva de «replay» debe tenerlo en cuenta.

**Recomendación (no implementada):** separar de forma explícita *estado simulado* (replay puro del servidor + entradas propias) y *estado de vista* (posición dibujada de cada luchador, con su propio suavizado), y que absorb() pase a operar solo sobre el segundo. Experimento de §7 (`PUREREPLAY`) cuantifica qué pasa con el estado simulado sin `absorb`.

## 6. Resultados del combate real (servidor y clientes reales, latencia simulada)
Banco: `tests/netcombat.ts` (2 corridas de 40 s por escenario; ambos jugadores son espectadores; el filtro es el mismo `PeerViewFilter` del juego aplicado cuadro a cuadro; las 3 estrategias se evalúan sobre la **misma** partida). Conductor: 8 direcciones con cambios cada 0,2–0,6 s, ataque continuo y todas las habilidades; en «columna» pelean alrededor de la columna central. **No es un humano:** cambia de dirección mucho más que una persona, así que el % de saltos de A es más alto que en las mediciones de caminata de la auditoría (8–12 %); las comparaciones entre estrategias son válidas, los valores absolutos no son «lo que verá un jugador».

Definiciones: *salto espurio* = el rival se dibuja a más de 550 px/s (2× la carrera) mientras el servidor **no** lo mueve así (se excluyen cargas y teletransportes reales). *Dibujado vs predicho* = cuánto se separa lo que se ve del punto que usa el hit-test del cliente. *Dibujado vs verdad al llegar mi acción* = distancia a la posición del servidor en el instante en que mi acción llega (ahora + ida). Falso positivo = al resolverse mi golpe se veía al rival al alcance (alcance + radio, sin columna entre ambos, con su posición **dibujada**) y el servidor falló; falso negativo = se veía fuera de alcance y el servidor acertó. Los golpes se emparejan por habilidad y tiempo (≈ +ida, tolerancia 450 ms).

### Tabla C1 — Suavidad y distancias (media de ambos espectadores y de 2 corridas de 40 s)

| Escenario | Estrategia | % cuadros con salto espurio (>2× sin que el servidor se mueva así) | Velocidad p99 (px/s) | Dibujado vs predicho (hit-test) media / p95 (px) | Dibujado vs verdad cuando llega mi acción media / p95 (px) |
|---|---|---|---|---|---|
| Guerrero vs Guerrero · RTT 250 (±12) | A actual | 24.5 % | 756 | 0.0 / 0.0 | 36.2 / 90.0 |
|  | B filtro 120 | 3.9 % | 658 | 31.0 / 60.1 | 43.2 / 99.3 |
|  | C filtro 200 | 2.2 % | 704 | 44.5 / 80.0 | 47.5 / 100.7 |
| Mago vs Arquero · RTT 250 (proyectiles, teletransporte) | A actual | 19.2 % | 736 | 0.0 / 0.0 | 28.8 / 85.5 |
|  | B filtro 120 | 3.0 % | 662 | 27.1 / 58.1 | 37.5 / 102.5 |
|  | C filtro 200 | 1.9 % | 690 | 39.6 / 76.0 | 43.5 / 109.2 |
| Asesino vs Pícaro · Ruinas, junto a columna · RTT 250 | A actual | 27.0 % | 1726 | 0.0 / 0.0 | 52.0 / 109.7 |
|  | B filtro 120 | 12.3 % | 1638 | 18.6 / 58.9 | 55.4 / 118.8 |
|  | C filtro 200 | 11.0 % | 1660 | 25.4 / 79.2 | 56.3 / 120.5 |
| Bárbaro vs Guerrero · Santuario, junto a columna · RTT 250 | A actual | 24.2 % | 756 | 0.0 / 0.0 | 41.0 / 100.1 |
|  | B filtro 120 | 2.6 % | 636 | 31.4 / 59.1 | 46.3 / 110.4 |
|  | C filtro 200 | 1.6 % | 649 | 44.2 / 79.4 | 49.0 / 114.5 |
| Guerrero vs Guerrero · RTT 300 ±120 (jitter alto) | A actual | 27.6 % | 753 | 0.0 / 0.0 | 52.2 / 115.0 |
|  | B filtro 120 | 5.3 % | 675 | 34.4 / 63.4 | 57.9 / 124.7 |
|  | C filtro 200 | 3.0 % | 719 | 48.9 / 83.8 | 60.0 / 126.5 |
| Mago vs Arquero · RTT 250 con corte de conexión de B | A actual | 19.7 % | 739 | 0.0 / 0.0 | 30.7 / 97.0 |
|  | B filtro 120 | 2.9 % | 654 | 27.0 / 57.5 | 38.8 / 112.6 |
|  | C filtro 200 | 1.6 % | 644 | 39.5 / 75.5 | 44.3 / 117.0 |
| Guerrero vs Guerrero · RTT 100 (control, red buena) | A actual | 5.9 % | 968 | 0.0 / 0.0 | 14.8 / 36.4 |
|  | B filtro 120 | 0.7 % | 742 | 23.5 / 40.7 | 22.1 / 55.9 |
|  | C filtro 200 | 0.6 % | 806 | 33.5 / 54.2 | 29.4 / 65.1 |
| Guerrero vs Guerrero · RTT 250, ambos con cuadros irregulares 20–60 ms | A actual | 19.7 % | 942 | 0.0 / 0.0 | 37.5 / 87.8 |
|  | B filtro 120 | 2.9 % | 624 | 28.9 / 57.1 | 42.0 / 100.7 |
|  | C filtro 200 | 1.6 % | 699 | 42.4 / 78.9 | 45.9 / 108.8 |

### Tabla C2 — Precisión de los golpes cuerpo a cuerpo propios: lo que se VE vs lo que confirma el servidor (suma de ambos jugadores y 2 corridas)

| Escenario | Golpes emparejados | El servidor acierta | Sim. del cliente coincide con el servidor | Estrategia | «Se ve al alcance» | Falsos positivos visuales (se veía al alcance y el servidor falló) | Falsos negativos visuales (se veía fuera de alcance y el servidor acertó) |
|---|---|---|---|---|---|---|---|
| Guerrero vs Guerrero · RTT 250 (±12) | 252 | 105 | 89 % | A actual | 100 | 10 (10 % de lo que se ve) | 15 (14 % de los aciertos) |
|  |  |  |  | B filtro 120 | 104 | 14 (13 % de lo que se ve) | 15 (14 % de los aciertos) |
|  |  |  |  | C filtro 200 | 104 | 15 (14 % de lo que se ve) | 16 (15 % de los aciertos) |
| Asesino vs Pícaro · Ruinas, junto a columna · RTT 250 | 197 | 112 | 74 % | A actual | 110 | 26 (24 % de lo que se ve) | 28 (25 % de los aciertos) |
|  |  |  |  | B filtro 120 | 113 | 29 (26 % de lo que se ve) | 28 (25 % de los aciertos) |
|  |  |  |  | C filtro 200 | 115 | 27 (23 % de lo que se ve) | 24 (21 % de los aciertos) |
| Bárbaro vs Guerrero · Santuario, junto a columna · RTT 250 | 223 | 131 | 86 % | A actual | 126 | 13 (10 % de lo que se ve) | 18 (14 % de los aciertos) |
|  |  |  |  | B filtro 120 | 131 | 18 (14 % de lo que se ve) | 18 (14 % de los aciertos) |
|  |  |  |  | C filtro 200 | 133 | 17 (13 % de lo que se ve) | 15 (11 % de los aciertos) |
| Guerrero vs Guerrero · RTT 300 ±120 (jitter alto) | 228 | 114 | 80 % | A actual | 97 | 14 (14 % de lo que se ve) | 31 (27 % de los aciertos) |
|  |  |  |  | B filtro 120 | 108 | 22 (20 % de lo que se ve) | 28 (25 % de los aciertos) |
|  |  |  |  | C filtro 200 | 116 | 22 (19 % de lo que se ve) | 20 (18 % de los aciertos) |
| Guerrero vs Guerrero · RTT 100 (control, red buena) | 255 | 155 | 97 % | A actual | 162 | 7 (4 % de lo que se ve) | 0 (0 % de los aciertos) |
|  |  |  |  | B filtro 120 | 157 | 6 (4 % de lo que se ve) | 4 (3 % de los aciertos) |
|  |  |  |  | C filtro 200 | 155 | 7 (5 % de lo que se ve) | 7 (5 % de los aciertos) |
| Guerrero vs Guerrero · RTT 250, ambos con cuadros irregulares 20–60 ms | 247 | 141 | 85 % | A actual | 131 | 11 (8 % de lo que se ve) | 21 (15 % de los aciertos) |
|  |  |  |  | B filtro 120 | 135 | 17 (13 % de lo que se ve) | 23 (16 % de los aciertos) |
|  |  |  |  | C filtro 200 | 136 | 19 (14 % de lo que se ve) | 24 (17 % de los aciertos) |

### Tabla C3 — Proyectiles propios y arrastre tras habilidades de desplazamiento del rival

| Escenario | Estrategia | Proyectiles predichos sobre el rival (confirmados por el servidor) | «Se ve el contacto» (impacto ≤ radio+6 px del rival dibujado) | Distancia impacto–rival dibujado media (px) | Arrastre máx. en los 300 ms tras teletransporte / carga / rodada / interrupción del rival (px) |
|---|---|---|---|---|---|
| Guerrero vs Guerrero · RTT 250 (±12) | A actual | — | — | — | dash: n=7, máx 0; interrupted: n=1, máx 0; roll: n=12, máx 0 |
|  | B filtro 120 | — | — | — | dash: n=7, máx 51; interrupted: n=1, máx 17; roll: n=12, máx 66 |
|  | C filtro 200 | — | — | — | dash: n=7, máx 69; interrupted: n=1, máx 17; roll: n=12, máx 80 |
| Mago vs Arquero · RTT 250 (proyectiles, teletransporte) | A actual | 48 (32) | 65 % | 23.6 | blink: n=3, máx 0; dash: n=1, máx 0; roll: n=9, máx 0 |
|  | B filtro 120 | 48 (32) | 31 % | 41.2 | blink: n=3, máx 24; dash: n=1, máx 23; roll: n=9, máx 54 |
|  | C filtro 200 | 48 (32) | 27 % | 52.1 | blink: n=3, máx 44; dash: n=1, máx 23; roll: n=9, máx 70 |
| Asesino vs Pícaro · Ruinas, junto a columna · RTT 250 | A actual | 5 (5) | 60 % | 22.6 | roll: n=8, máx 0 |
|  | B filtro 120 | 5 (5) | 60 % | 33.5 | roll: n=8, máx 59 |
|  | C filtro 200 | 5 (5) | 20 % | 43.5 | roll: n=8, máx 78 |
| Bárbaro vs Guerrero · Santuario, junto a columna · RTT 250 | A actual | — | — | — | dash: n=2, máx 0; interrupted: n=2, máx 0; roll: n=6, máx 0 |
|  | B filtro 120 | — | — | — | dash: n=2, máx 37; interrupted: n=2, máx 39; roll: n=6, máx 57 |
|  | C filtro 200 | — | — | — | dash: n=2, máx 43; interrupted: n=2, máx 49; roll: n=6, máx 69 |
| Guerrero vs Guerrero · RTT 300 ±120 (jitter alto) | A actual | — | — | — | dash: n=7, máx 0; roll: n=9, máx 0 |
|  | B filtro 120 | — | — | — | dash: n=7, máx 39; roll: n=9, máx 60 |
|  | C filtro 200 | — | — | — | dash: n=7, máx 56; roll: n=9, máx 76 |
| Mago vs Arquero · RTT 250 con corte de conexión de B | A actual | 49 (32) | 55 % | 24.9 | blink: n=2, máx 0; dash: n=4, máx 0; roll: n=6, máx 0 |
|  | B filtro 120 | 49 (32) | 47 % | 35.3 | blink: n=2, máx 21; dash: n=4, máx 64; roll: n=6, máx 52 |
|  | C filtro 200 | 49 (32) | 41 % | 44.4 | blink: n=2, máx 21; dash: n=4, máx 84; roll: n=6, máx 63 |
| Guerrero vs Guerrero · RTT 100 (control, red buena) | A actual | — | — | — | dash: n=7, máx 0; roll: n=7, máx 0 |
|  | B filtro 120 | — | — | — | dash: n=7, máx 60; roll: n=7, máx 45 |
|  | C filtro 200 | — | — | — | dash: n=7, máx 62; roll: n=7, máx 52 |
| Guerrero vs Guerrero · RTT 250, ambos con cuadros irregulares 20–60 ms | A actual | — | — | — | dash: n=3, máx 0; interrupted: n=1, máx 0; roll: n=9, máx 0 |
|  | B filtro 120 | — | — | — | dash: n=3, máx 65; interrupted: n=1, máx 39; roll: n=9, máx 40 |
|  | C filtro 200 | — | — | — | dash: n=3, máx 82; interrupted: n=1, máx 48; roll: n=9, máx 51 |

### Tabla C4 — Eventos que el cliente no había predicho (llegaron después con el estado del servidor) y reconexiones

| Escenario | Golpes tardíos recibidos | Golpes tardíos propios | Eventos tardíos totales | Reconexiones vistas | Reinicios del filtro B / C (suma) |
|---|---|---|---|---|---|
| Guerrero vs Guerrero · RTT 250 (±12) | 30 | 21 | 300 | 0 | 6 / 6 |
| Mago vs Arquero · RTT 250 (proyectiles, teletransporte) | 0 | 24 | 194 | 0 | 7 / 7 |
| Asesino vs Pícaro · Ruinas, junto a columna · RTT 250 | 36 | 29 | 344 | 0 | 11 / 11 |
| Bárbaro vs Guerrero · Santuario, junto a columna · RTT 250 | 32 | 22 | 288 | 0 | 6 / 6 |
| Guerrero vs Guerrero · RTT 300 ±120 (jitter alto) | 70 | 58 | 721 | 0 | 11 / 11 |
| Mago vs Arquero · RTT 250 con corte de conexión de B | 1 | 23 | 202 | 2 | 11 / 11 |
| Guerrero vs Guerrero · RTT 100 (control, red buena) | 8 | 1 | 98 | 0 | 4 / 4 |
| Guerrero vs Guerrero · RTT 250, ambos con cuadros irregulares 20–60 ms | 49 | 30 | 390 | 0 | 7 / 7 |

### Lectura
1. **Suavidad:** el filtro baja los saltos espurios de 19–28 % (A) a 2,6–5,3 % (B) y 1,6–3,0 % (C) con RTT 250–300; con RTT 100 de 5,9 % a 0,7 % / 0,6 %. Los cuadros irregulares (20–60 ms) no cambian la ventaja (19,7 → 2,9 → 1,6 %). **Ruinas junto a la columna** queda más alto (A 27,0 → B 12,3 → C 11,0 %, p99 ≈ 1700 px/s en las tres): ese promedio incluye **una corrida atípica** (espectador A con 54 % de cuadros espurios y p99 4561 px/s *incluso sin filtro*). Repetí el escenario 5 veces más (`reproduccion_ruinas/`, 10 espectadores): A 10,9–18,3 %, B 1,1–5,1 %, C 0,7–3,3 %; la corrida atípica **no se reprodujo**. No logré determinar su causa (puede ser una corrección grande del predictor junto a la columna o un artefacto del conductor del banco); queda registrada como pendiente en `KNOWN_ISSUES.md` en lugar de descartarla.
2. **Golpes cuerpo a cuerpo (falsos positivos + falsos negativos):** Guerrero RTT 250: A 25 / B 29 / C 31 de 252; Santuario: 31 / 36 / 32 de 223; Ruinas: 54 / 57 / 51 de 197; cuadros irregulares: 32 / 40 / 43 de 247; RTT 300 con jitter: 45 / 50 / 42 de 228. O sea: **B queda 0–8 errores por encima de A y C va de −3 a +8**; no hay una mejora de precisión con ninguno. B cambia algo el tipo de error (más falsos positivos: el rival dibujado queda detrás y se lo ve al alcance cuando ya se movió). **RTT 100:** A 7 / B 10 / C 14 de 255 (diferencia pequeña y ruidosa: una primera tanda dio 7 → 18, esta 7 → 10).
3. **Proyectiles:** «se ve el contacto» cae (Mago vs Arquero: 65 % → 31 % B → 27 % C; con reconexión 55 → 47 → 41 %; Ruinas, solo 5 proyectiles: 60 → 60 → 20 %) y el impacto queda más lejos del rival dibujado (23,6 → 41,2 → 52,1 px). Es el efecto directo de dibujar al rival detrás del hit-test mientras el proyectil sigue la trayectoria simulada. Es **la principal pérdida visual** del filtro y **no se resolvió** (ver §7).
4. **Distancia a la verdad al llegar mi acción (media):** Guerrero 36,2 → 43,2 (B, +7) → 47,5 (C, +11); Mago-Arquero 28,8 → 37,5 → 43,5; Bárbaro 41,0 → 46,3 → 49,0; RTT 300: 52,2 → 57,9 → 60,0; RTT 100: 14,8 → 22,1 → 29,4. Separación media dibujado–hit-test: B 19–34 px, C 25–49 px.
5. **Teletransportes / cargas / rodadas / interrupciones del rival:** arrastre máximo en los 300 ms siguientes: B 17–66 px (media 22–43 con habilidades forzadas), C 17–84 px; A 0 (dibuja el estado predicho). Los saltos > 110 px reinician el filtro, pero el arrastre medido tras `blink` en B sigue siendo 21–48 px (no 0); no analicé la causa exacta (probablemente el tramo corto del teletransporte, por debajo de 110 px, que el filtro recorre en vez de reiniciar).
6. **Reconexión:** el espectador B vio 2 reconexiones (1 por corrida) en el escenario con corte; el filtro se reinició en cada una y no se observaron saltos dibujados > 220 px (la prueba de navegador confirma época y reinicio).
7. **Sorpresas (eventos no predichos):** a RTT 250 hay 194–390 eventos tardíos por escenario (2 × 40 s, ambos espectadores; Tabla C4), con 30–70 golpes tardíos recibidos y 21–58 propios; suben con jitter alto (721 a RTT 300 ±120) y bajan con RTT 100 (98). Son independientes de la estrategia (el filtro es solo visual).

### Habilidades de desplazamiento (cargas, teletransportes, rodadas)
| Escenario (RTT 250, habilidades forzadas) | Eventos de desplazamiento del servidor | Estrategia | Saltos espurios | Arrastre máx. en 300 ms tras el evento del rival (n, media / máx px) |
|---|---|---|---|---|
| Guerrero vs Guerrero · coliseo | dash 20, interrupted 4, roll 37 | A actual | 26.9 % | dash: n=10, 0 / 0; interrupted: n=4, 0 / 0; roll: n=12, 0 / 0 |
|  |  | B 120 ms | 4.6 % | dash: n=10, 42 / 64; interrupted: n=4, 22 / 26; roll: n=12, 33 / 48 |
|  |  | C 200 ms | 2.9 % | dash: n=10, 51 / 79; interrupted: n=4, 31 / 39; roll: n=12, 44 / 62 |
| Mago vs Arquero · coliseo | blink 8, dash 10, leapLand 10, roll 36 | A actual | 19.5 % | blink: n=4, 0 / 0; dash: n=3, 0 / 0; roll: n=8, 0 / 0 |
|  |  | B 120 ms | 3.1 % | blink: n=4, 27 / 31; dash: n=3, 26 / 38; roll: n=8, 32 / 48 |
|  |  | C 200 ms | 2.3 % | blink: n=4, 30 / 44; dash: n=3, 37 / 52; roll: n=8, 42 / 70 |
| Asesino vs Pícaro · Ruinas, columna | ambush 2, blink 5, channel 2, roll 22, shadow 5 | A actual | 12.9 % | blink: n=3, 0 / 0; roll: n=8, 0 / 0 |
|  |  | B 120 ms | 2.6 % | blink: n=3, 38 / 48; roll: n=8, 29 / 44 |
|  |  | C 200 ms | 1.9 % | blink: n=3, 43 / 63; roll: n=8, 38 / 63 |
| Bárbaro vs Pícaro · Santuario, columna | ambush 2, dash 6, leapLand 6, roll 32 | A actual | 15.6 % | dash: n=1, 0 / 0; roll: n=13, 0 / 0 |
|  |  | B 120 ms | 2.7 % | dash: n=1, 43 / 43; roll: n=13, 29 / 54 |
|  |  | C 200 ms | 1.7 % | dash: n=1, 44 / 44; roll: n=13, 34 / 70 |

## 7. Experimentos adicionales y límites
**Replay puro (sin `absorb`)** — para evaluar el diseño de §5: con `snapAt = 0` cada corrección se aplica entera (el estado predictivo queda igual al replay del servidor). Resultado (Guerrero vs Guerrero, RTT 250, 2 × 40 s; la fila «Actual» es la misma corrida base de la Tabla C1):

| Variante (Guerrero vs Guerrero, RTT 250) | Golpes emparejados | La simulación del cliente coincide con el servidor | Eventos tardíos (golpes tardíos) | Saltos espurios (estrategia A) | Velocidad p99 | Dibujado vs verdad al llegar mi acción |
|---|---|---|---|---|---|---|
| Actual (`absorb`: corrección repartida en pasos) | 252 | 89 % | 300 (51) | 24.5 % | 756 | 36.2 px |
| Replay puro (`snapAt = 0`: corrección entera de golpe) | 244 | 90 % | 303 (61) | 13.4 % | 4735 | 32.8 px |

**Lectura:** `absorb()` cuesta ≈ 1 punto de coincidencia de golpes (89 % → 90 % sin él, dentro del ruido) y ≈ 3 px de distancia a la verdad (36,2 → 32,8 px), pero **evita correcciones enormes de golpe**: sin él la velocidad p99 pasa de 756 a 4735 px/s (saltos de cientos de píxeles), aunque baja el % de cuadros espurios (24,5 → 13,4 %: menos cuadros pero mucho más grandes). No hay un empate claro: sustenta la recomendación de **separar estado simulado y estado de vista** (con suavizado propio), no la de quitar `absorb()`.

**Límites conocidos del filtro:**
- Los **proyectiles** y las zonas de efecto siguen la trayectoria simulada; el rival dibujado queda detrás. Opciones futuras (no implementadas): dibujar el impacto sobre el rival dibujado (ya se hace para el efecto del impacto, no para el proyectil en vuelo), o acortar T cuando el rival tenga línea de tiro.
- Con RTT bajo el filtro quita precisión: la variante adaptativa (T proporcional al RTT/jitter, 0 por debajo de ≈ 120–150 ms) es el siguiente experimento razonable.
- Mediciones de precisión: modelo con posiciones dibujadas, **no** percepción humana ni dibujado real con GPU.

## 8. Prueba humana pendiente (la que decide)
1. Abrí la beta en el mismo equipo con `?suav=a`, `?suav=b` y `?suav=c` (y `&netdebug=1` en una) y jugá 2–3 partidas con el mismo rival, en el mismo orden rotado, sin saber cuál es cuál si es posible.
2. Anotá para cada una: ¿se ve el rival a saltos? ¿sentís que los golpes «no entran» o «entran de lejos»? ¿los proyectiles parecen pasar de largo?
3. Medí antes el RTT hacia São Paulo con `docs/MEDIR_LATENCIA_SAO_PAULO.md` (página `…/beta/latencia.html`).

## 9. Reproducir
```bash
npx tsx --test tests/viewfilter.test.ts                      # 11 pruebas del filtro
JSON=1 npx tsx tests/netaudit.ts 0 0 25                      # banco de suavidad (ver cabecera del archivo)
JSON=1 npx tsx tests/netcombat.ts warrior warrior coliseum 125 12 125 12 40      # clases, arena, ida/jitter A y B, segundos
COLUMN=1 ABIL=1 PUREREPLAY=1 RECONNECT=1 FRAMEJ=AB …         # variantes (ver cabecera de tests/netcombat.ts)
python3 -I tests/browser/suavizado.py                        # navegador: selector, filtro, reconexión (build y build:server antes)
```
Datos crudos (JSON + `tablas.md`, habilidades forzadas, replay puro y repeticiones de Ruinas): `docs/auditoria_datos/combate_v087/`, `docs/auditoria_datos/audit5_corregido/`.

## 10. Qué NO se midió
Percepción humana, GPU/60 FPS reales, iPhone/Android reales, el servidor de Render ni el RTT real Argentina–Ohio/São Paulo (el banco simula la red dentro del sandbox). El conductor del banco cambia de dirección mucho más que una persona, así que los porcentajes absolutos de A son más altos que los de una partida real; solo las comparaciones A/B/C son válidas. No se declara «solucionado»: el filtro reduce los saltos visuales medidos pero no mejora (y en proyectiles empeora) la precisión competitiva a RTT 250; la decisión es de la prueba humana de §8.
