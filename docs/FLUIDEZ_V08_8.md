# v0.8.8 — Decisión estructural del multijugador: qué se midió, qué se descartó y qué falta

Estado: **experimental, apagado por defecto** (A = sistema actual en todos los modos). Publicado solo en `beta/`. Sustituye las conclusiones provisionales de `docs/FLUIDEZ_V08_7.md` donde se contradigan.

## 0. Conclusión en cinco líneas
1. **No hay un defecto estructural que justifique reconstruir la sincronización.** Se probaron, con el mismo banco y los mismos escenarios, las dos alternativas «de manual»: **interpolación de estados autoritativos** (retraso 100 y 60 ms) y **compensación de latencia en el servidor** (estimada de forma contrafactual). Ninguna mejora a la vez suavidad y precisión: la interpolación da la misma suavidad que el filtro B pero con **peor** distancia a la verdad y **peor** contacto de proyectiles; la compensación cambia ≈ 7 % de los golpes y en ambas direcciones (ganados ≈ perdidos), sin ventaja neta (§4).
2. **La variable dominante es el RTT** (§3): con RTT ≤ 100 ms el sistema actual (A) ya es suave y preciso (5,5 % de cuadros con salto y 1,6 % de golpes mal vistos, con un conductor que cambia de dirección mucho más que una persona); con RTT 250–300 (el medido en tu beta contra Ohio: 272–340 ms) llega a 22–29 % de cuadros con salto y ≈ 11 % de golpes mal vistos.
3. **Ninguna solución de código elimina eso a RTT alto sin pagar precisión** (frontera de Pareto del banco): los filtros bajan los saltos a 2–6 % pero el rival se dibuja 6–13 px más lejos de la verdad y el contacto de los proyectiles cae de ≈ 60 % a ≈ 15–33 %.
4. **Lo que sí se implementó** (experimental, sin tocar simulación ni servidor): estrategia **D automática** (`?suav=auto`: el filtro es 0 con RTT ≤ 90 ms y sube de forma gradual hasta 120 ms con RTT ≥ 200 ms) y **guarda de clasificatorias** (en ranked la estrategia efectiva es SIEMPRE A, aunque la URL pida otra). Medidor de latencia v2 con **WebSocket real** y detector de dibujado por software.
5. **Lo que NO pude hacer:** medir desde Argentina (no tengo acceso a tu Chrome ni a tu red; el sandbox no alcanza a Render ni a GitHub Pages, y el servidor rechaza orígenes ajenos a propósito: no se evita esa validación). La medición real queda a un clic tuyo (§2).

## 1. Qué se pidió y qué se hizo
| Pedido | Resultado |
|---|---|
| Medir desde tu Chrome HTTP vs WebSocket vs São Paulo/Ohio/otras | **No realizable por mí** (§2). `beta/latencia.html` ahora mide HTTP a São Paulo, Ohio y Virginia **y** ping/pong de WebSocket real al servidor del juego (40 muestras: mediana, p90, máximo, desvío, tiempo de apertura) y detecta si el navegador dibuja por software |
| Auditar el sistema actual | §5 (sin repetir lo ya medido en v0.8.6/v0.8.7) |
| Solución estructural | Evaluada con datos y **descartada** (§4); no se justifica una rama de reconstrucción |
| Alternativa que mejore suavidad + proyectiles + precisión + esquiva + justicia | No existe en los datos: ninguna estrategia ganó en todo (§3–§4). La mejor relación es D (automática) |
| No habilitar experimentales en clasificatorias | Hecho y probado: `effectiveSmooth()` fuerza A en ranked (prueba unitaria) |
| Pruebas a 25–300 ms, asimetría, jitter, pérdida, cuerpo a cuerpo y distancia | Barrido de §3 (50, 100, 150, 200, 250, 300; asimétrica 25/150±60; jitter; «pérdida» emulada; Guerrero, Mago-Arquero, Asesino-Pícaro con columna) |
| Rendimiento | §6 |

**Limitación de las pruebas:** son de laboratorio. Servidor real (el mismo código de Render) y clientes reales de simulación en el mismo equipo, con la red simulada por un proxy (`tests/helpers/latproxy.ts`). La «pérdida de paquetes» se emula como detenciones por retransmisión de TCP (WebSocket no pierde mensajes: los retrasa), no como pérdida UDP. No hay pruebas con humanos, GPU, celular físico ni el servidor desplegado.

## 2. Medición desde Argentina (lo único que falta y que solo puede hacer tu navegador)
1. Abrí `https://pregely46.github.io/arena-legends/beta/latencia.html` en la PC y otra vez en el celular (Wi-Fi y datos móviles).
2. Tocá **Medir** (tarda ≈ 1–2 min; si el servidor de Render dormía, el WebSocket tarda hasta 1 min en abrir y eso se informa aparte) y **Copiar resultado**; pegámelo.
Las filas «HTTP» (São Paulo/Ohio/Virginia de AWS) indican **distancia a cada región**; la fila «WebSocket REAL» es lo que vive la partida. **No son equivalentes**: HTTP incluye el protocolo web y no pasa por el proxy de Render. Decisión a tomar con ese número (§8).

## 3. Barrido de RTT y comparación de estrategias (lo medido)
Banco `tests/netcombat.ts` (v0.8.8: + estrategias de interpolación `I` = 100 ms y `J` = 60 ms, + `D` automática, + variable `STALL`, + contrafactual de compensación). 2 corridas × 40 s por escenario, ambos jugadores son espectadores. **El conductor no es una persona** (cambia de dirección cada 0,2–0,6 s, ataca sin parar): los valores absolutos de A son más altos que los de una partida real; las comparaciones entre estrategias son válidas. Definiciones en `docs/FLUIDEZ_V08_7.md` §6 (salto espurio, falsos positivos/negativos de golpe, contacto de proyectiles).

Dosis–respuesta del sistema actual (A) y del filtro B (Guerrero vs Guerrero):

| RTT simulado | Cuadros con salto (A → B) | Errores de golpe A (de ≈ 245) | Errores de golpe B | Distancia a la verdad al llegar mi acción A / B (px) |
|---|---|---|---|---|
| 50 | 1,0 % → 0,1 % | 4 (1,7 %) | 13 | 6,9 / 14,8 |
| 100 | 5,5 % → 0,5 % | 4 (1,6 %) | 7 | 12,6 / 21,4 |
| 150 ±30 | 10–12 % → 1,0 % | 22 (8,8 %) | 27 | 20,6 / 27,5 |
| 200 | 17,7 % → 1,7 % | 14 (5,9 %) | 20 | 28,8 / 34,8 |
| 250 | 22–23 % → 2,3 % | 26 (10,5 %) | 31 | 36,0 / 42,2 |
| 300 ±40 | 29,4 % → 6,0 % | 28 (11,3 %) | 34 | 48,5 / 55,0 |

Lectura:
- **A degrada de forma casi lineal con el RTT**, y por encima de ≈ 120–150 ms aparecen los saltos y los desajustes de golpe que describís. A RTT ≤ 100 no hay un problema medible.
- **B baja los saltos 5–11 veces en todo el rango** y cuesta +6 a +9 px de distancia a la verdad y entre +3 y +9 golpes mal vistos de ≈ 245 (≈ 1–4 puntos). Con RTT ≤ 100 casi no hace falta.
- **Interpolación (I/J)**: suavidad equivalente a B (2–3 %), pero **más lejos de la verdad que B** (p. ej. RTT 250: 52 / 47 px contra 42 px) y **peor en proyectiles** (§4).

### Tabla V1 — Suavidad y precisión por escenario (media de 2 corridas × 2 espectadores; suma de golpes)

| Escenario | Estrategia | % cuadros con salto espurio | Vel. p99 (px/s) | Dibujado vs verdad al llegar mi acción (px) | Errores de golpe: falsos + / falsos − (de N) | «Se ve el contacto» de proyectiles |
|---|---|---|---|---|---|---|
| Guerrero vs Guerrero · RTT 50 (ida 25) | A actual | 1.0 % | 1102 | 6.9 | 3 / 1 (de 234) | — |
|  | B filtro 120 | 0.1 % | 841 | 14.8 | 8 / 5 (de 234) | — |
|  | C filtro 200 | 0.2 % | 905 | 22.9 | 9 / 7 (de 234) | — |
|  | I interp. 100 ms | 1.9 % | 878 | 24.8 | 10 / 9 (de 234) | — |
|  | J interp. 60 ms | 1.4 % | 878 | 18.4 | 8 / 7 (de 234) | — |
| … RTT 100 (ida 50) | A actual | 5.5 % | 1056 | 12.6 | 1 / 3 (de 251) | — |
|  | B filtro 120 | 0.5 % | 879 | 21.4 | 3 / 4 (de 251) | — |
|  | C filtro 200 | 0.5 % | 961 | 29.6 | 2 / 5 (de 251) | — |
|  | I interp. 100 ms | 2.6 % | 992 | 35.8 | 4 / 4 (de 251) | — |
|  | J interp. 60 ms | 2.0 % | 992 | 29.1 | 3 / 5 (de 251) | — |
| … RTT 150 ±30 (ida 75 ±15) | A actual | 10.3 % | 741 | 20.6 | 9 / 13 (de 249) | — |
|  | B filtro 120 | 1.0 % | 593 | 27.5 | 13 / 14 (de 249) | — |
|  | C filtro 200 | 0.9 % | 611 | 33.8 | 16 / 16 (de 249) | — |
|  | I interp. 100 ms | 2.8 % | 820 | 38.6 | 14 / 18 (de 249) | — |
|  | J interp. 60 ms | 2.1 % | 825 | 33.1 | 12 / 14 (de 249) | — |
| … RTT 200 (ida 100) | A actual | 17.7 % | 747 | 28.8 | 4 / 10 (de 238) | — |
|  | B filtro 120 | 1.7 % | 630 | 34.8 | 8 / 12 (de 238) | — |
|  | C filtro 200 | 1.5 % | 641 | 39.4 | 9 / 13 (de 238) | — |
|  | I interp. 100 ms | 2.5 % | 932 | 48.5 | 10 / 14 (de 238) | — |
|  | J interp. 60 ms | 2.1 % | 939 | 43.1 | 10 / 12 (de 238) | — |
| … RTT 250 (ida 125) | A actual | 22.4 % | 756 | 36.0 | 8 / 18 (de 248) | — |
|  | B filtro 120 | 2.3 % | 600 | 42.2 | 15 / 16 (de 248) | — |
|  | C filtro 200 | 1.2 % | 611 | 46.1 | 18 / 13 (de 248) | — |
|  | I interp. 100 ms | 2.3 % | 818 | 52.2 | 19 / 10 (de 248) | — |
|  | J interp. 60 ms | 2.3 % | 820 | 47.4 | 16 / 9 (de 248) | — |
| … RTT 300 ±40 (ida 150 ±20) | A actual | 29.4 % | 756 | 48.5 | 12 / 16 (de 247) | — |
|  | B filtro 120 | 6.0 % | 689 | 55.0 | 19 / 15 (de 247) | — |
|  | C filtro 200 | 3.8 % | 716 | 57.9 | 21 / 17 (de 247) | — |
|  | I interp. 100 ms | 3.2 % | 905 | 61.6 | 24 / 12 (de 247) | — |
|  | J interp. 60 ms | 2.9 % | 935 | 56.9 | 21 / 12 (de 247) | — |
| Asimétrica: A ida 25 · B ida 150 ±60 | A actual | 13.8 % | 819 | 28.4 | 9 / 13 (de 219) | — |
|  | B filtro 120 | 3.3 % | 742 | 36.5 | 11 / 15 (de 219) | — |
|  | C filtro 200 | 2.1 % | 784 | 42.0 | 10 / 15 (de 219) | — |
|  | I interp. 100 ms | 3.2 % | 917 | 42.2 | 11 / 9 (de 219) | — |
|  | J interp. 60 ms | 5.5 % | 1060 | 37.3 | 9 / 9 (de 219) | — |
| RTT 250 + pérdida emulada (2 % de mensajes con +150 ms) | A actual | 26.6 % | 755 | 42.3 | 11 / 20 (de 238) | — |
|  | B filtro 120 | 4.2 % | 672 | 47.9 | 19 / 21 (de 238) | — |
|  | C filtro 200 | 2.9 % | 734 | 50.8 | 20 / 18 (de 238) | — |
|  | D auto (T según RTT) | 4.2 % | 672 | 47.9 | 19 / 21 (de 238) | — |
|  | I interp. 100 ms | 3.6 % | 1050 | 56.2 | 19 / 20 (de 238) | — |
|  | J interp. 60 ms | 3.4 % | 1050 | 51.5 | 18 / 21 (de 238) | — |
| Mago vs Arquero · RTT 150 | A actual | 9.7 % | 787 | 14.1 | 0 / 0 (de 0) | 56 % (n=55) |
|  | B filtro 120 | 0.9 % | 650 | 23.5 | 0 / 0 (de 0) | 33 % (n=55) |
|  | C filtro 200 | 0.9 % | 698 | 31.4 | 0 / 0 (de 0) | 27 % (n=55) |
|  | D auto (T según RTT) | 1.9 % | 674 | 17.4 | 0 / 0 (de 0) | 36 % (n=55) |
|  | I interp. 100 ms | 2.3 % | 840 | 39.4 | 0 / 0 (de 0) | 25 % (n=55) |
|  | J interp. 60 ms | 1.9 % | 840 | 33.5 | 0 / 0 (de 0) | 27 % (n=55) |
| Mago vs Arquero · RTT 250 | A actual | 19.0 % | 739 | 27.9 | 0 / 0 (de 0) | 62 % (n=39) |
|  | B filtro 120 | 3.5 % | 651 | 36.5 | 0 / 0 (de 0) | 33 % (n=39) |
|  | C filtro 200 | 2.3 % | 683 | 42.3 | 0 / 0 (de 0) | 28 % (n=39) |
|  | D auto (T según RTT) | 3.5 % | 651 | 36.5 | 0 / 0 (de 0) | 33 % (n=39) |
|  | I interp. 100 ms | 2.8 % | 826 | 51.8 | 0 / 0 (de 0) | 15 % (n=39) |
|  | J interp. 60 ms | 2.6 % | 837 | 46.8 | 0 / 0 (de 0) | 15 % (n=39) |
| Asesino vs Pícaro · Ruinas, columna · RTT 250 | A actual | 14.5 % | 784 | 39.2 | 8 / 22 (de 213) | 83 % (n=6) |
|  | B filtro 120 | 2.7 % | 683 | 44.2 | 14 / 18 (de 213) | 33 % (n=6) |
|  | C filtro 200 | 2.0 % | 698 | 47.0 | 16 / 17 (de 213) | 50 % (n=6) |
|  | D auto (T según RTT) | 2.7 % | 683 | 44.2 | 14 / 18 (de 213) | 33 % (n=6) |
|  | I interp. 100 ms | 1.4 % | 651 | 51.0 | 13 / 21 (de 213) | 33 % (n=6) |
|  | J interp. 60 ms | 1.3 % | 657 | 46.7 | 13 / 19 (de 213) | 33 % (n=6) |

### Tabla V2 — Compensación de latencia del servidor (contrafactual, NO implementada): qué cambiaría

| Escenario | Tope | Golpes evaluados | Aciertos hoy | Aciertos con compensación | Ganados / perdidos | Víctima fuera de alcance al recibirlo (media / p95 px) |
|---|---|---|---|---|---|---|
| Guerrero vs Guerrero · RTT 50 (ida 25) | 100 ms | 249 | 159 | 160 | 6 / 5 | 52 / 76 |
|  | 200 ms | 249 | 159 | 159 | 8 / 8 | 30 / 76 |
|  | 350 ms | 249 | 159 | 159 | 8 / 8 | 30 / 76 |
| … RTT 100 (ida 50) | 100 ms | 254 | 117 | 114 | 1 / 4 | 21 / 21 |
|  | 200 ms | 254 | 117 | 116 | 3 / 4 | 53 / 129 |
|  | 350 ms | 254 | 117 | 116 | 3 / 4 | 53 / 129 |
| … RTT 150 ±30 (ida 75 ±15) | 100 ms | 252 | 149 | 148 | 5 / 6 | 14 / 51 |
|  | 200 ms | 252 | 149 | 146 | 11 / 14 | 39 / 122 |
|  | 350 ms | 252 | 149 | 145 | 13 / 17 | 39 / 122 |
| … RTT 200 (ida 100) | 100 ms | 244 | 120 | 120 | 3 / 3 | 38 / 48 |
|  | 200 ms | 244 | 120 | 121 | 8 / 7 | 34 / 48 |
|  | 350 ms | 244 | 120 | 115 | 10 / 15 | 32 / 55 |
| … RTT 250 (ida 125) | 100 ms | 251 | 140 | 143 | 6 / 3 | 16 / 28 |
|  | 200 ms | 251 | 140 | 145 | 11 / 6 | 21 / 36 |
|  | 350 ms | 251 | 140 | 146 | 16 / 10 | 27 / 64 |
| … RTT 300 ±40 (ida 150 ±20) | 100 ms | 251 | 105 | 111 | 8 / 2 | 30 / 80 |
|  | 200 ms | 251 | 105 | 115 | 13 / 3 | 32 / 118 |
|  | 350 ms | 251 | 105 | 112 | 18 / 11 | 31 / 118 |
| Asimétrica: A ida 25 · B ida 150 ±60 | 100 ms | 255 | 126 | 123 | 4 / 7 | 13 / 22 |
|  | 200 ms | 255 | 126 | 127 | 8 / 7 | 10 / 43 |
|  | 350 ms | 255 | 126 | 124 | 8 / 10 | 33 / 161 |
| RTT 250 + pérdida emulada (2 % de mensajes con +150 ms) | 100 ms | 255 | 150 | 150 | 5 / 5 | 17 / 54 |
|  | 200 ms | 255 | 150 | 146 | 10 / 14 | 16 / 54 |
|  | 350 ms | 255 | 150 | 148 | 22 / 24 | 29 / 117 |
| Mago vs Arquero · RTT 150 | 100 ms | 0 | 0 | 0 | 0 / 0 | 0 / 0 |
|  | 200 ms | 0 | 0 | 0 | 0 / 0 | 0 / 0 |
|  | 350 ms | 0 | 0 | 0 | 0 / 0 | 0 / 0 |
| Mago vs Arquero · RTT 250 | 100 ms | 0 | 0 | 0 | 0 / 0 | 0 / 0 |
|  | 200 ms | 0 | 0 | 0 | 0 / 0 | 0 / 0 |
|  | 350 ms | 0 | 0 | 0 | 0 / 0 | 0 / 0 |
| Asesino vs Pícaro · Ruinas, columna · RTT 250 | 100 ms | 219 | 119 | 119 | 5 / 5 | 11 / 21 |
|  | 200 ms | 219 | 119 | 125 | 10 / 4 | 16 / 40 |
|  | 350 ms | 219 | 119 | 113 | 12 / 18 | 19 / 48 |

### Estrategia D (automática) — RTT 100, 150 y 250
En el banco la constante de D se fija por escenario (el RTT simulado es constante): T = 11 ms a RTT 100, 66 ms a RTT 150, 120 ms a RTT 250.

### Tabla V1 — Suavidad y precisión por escenario (media de 2 corridas × 2 espectadores; suma de golpes)

| Escenario | Estrategia | % cuadros con salto espurio | Vel. p99 (px/s) | Dibujado vs verdad al llegar mi acción (px) | Errores de golpe: falsos + / falsos − (de N) | «Se ve el contacto» de proyectiles |
|---|---|---|---|---|---|---|
| … RTT 100 (ida 50) | A actual | 5.6 % | 890 | 13.7 | 4 / 4 (de 246) | — |
|  | B filtro 120 | 0.5 % | 746 | 20.6 | 7 / 4 (de 246) | — |
|  | C filtro 200 | 0.5 % | 778 | 27.6 | 12 / 10 (de 246) | — |
|  | D auto (T según RTT) | 3.7 % | 825 | 13.5 | 5 / 4 (de 246) | — |
|  | I interp. 100 ms | 2.5 % | 938 | 33.5 | 13 / 15 (de 246) | — |
|  | J interp. 60 ms | 1.9 % | 940 | 27.3 | 11 / 11 (de 246) | — |
| … RTT 150 ±30 (ida 75 ±15) | A actual | 12.2 % | 768 | 22.4 | 10 / 13 (de 248) | — |
|  | B filtro 120 | 1.1 % | 650 | 30.1 | 9 / 18 (de 248) | — |
|  | C filtro 200 | 0.9 % | 689 | 36.4 | 8 / 14 (de 248) | — |
|  | D auto (T según RTT) | 3.3 % | 674 | 25.1 | 10 / 18 (de 248) | — |
|  | I interp. 100 ms | 3.1 % | 935 | 42.4 | 10 / 18 (de 248) | — |
|  | J interp. 60 ms | 2.4 % | 943 | 36.3 | 9 / 17 (de 248) | — |
| … RTT 250 (ida 125) | A actual | 22.8 % | 751 | 36.4 | 13 / 23 (de 248) | — |
|  | B filtro 120 | 3.3 % | 668 | 42.8 | 12 / 19 (de 248) | — |
|  | C filtro 200 | 1.9 % | 694 | 46.1 | 15 / 17 (de 248) | — |
|  | D auto (T según RTT) | 3.3 % | 668 | 42.8 | 12 / 19 (de 248) | — |
|  | I interp. 100 ms | 2.2 % | 826 | 51.2 | 12 / 17 (de 248) | — |
|  | J interp. 60 ms | 1.9 % | 826 | 46.5 | 11 / 16 (de 248) | — |

### Tabla V2 — Compensación de latencia del servidor (contrafactual, NO implementada): qué cambiaría

| Escenario | Tope | Golpes evaluados | Aciertos hoy | Aciertos con compensación | Ganados / perdidos | Víctima fuera de alcance al recibirlo (media / p95 px) |
|---|---|---|---|---|---|---|
| … RTT 100 (ida 50) | 100 ms | 249 | 136 | 138 | 6 / 4 | 23 / 78 |
|  | 200 ms | 249 | 136 | 135 | 12 / 13 | 34 / 102 |
|  | 350 ms | 249 | 136 | 135 | 12 / 13 | 34 / 102 |
| … RTT 150 ±30 (ida 75 ±15) | 100 ms | 251 | 139 | 136 | 3 / 6 | 10 / 18 |
|  | 200 ms | 251 | 139 | 133 | 6 / 12 | 31 / 62 |
|  | 350 ms | 251 | 139 | 130 | 8 / 17 | 53 / 224 |
| … RTT 250 (ida 125) | 100 ms | 254 | 144 | 140 | 3 / 7 | 7 / 12 |
|  | 200 ms | 254 | 144 | 133 | 4 / 15 | 16 / 40 |
|  | 350 ms | 254 | 144 | 139 | 12 / 17 | 30 / 124 |

Resumen de D: a RTT 100 queda prácticamente como A (distancia 13,5 contra 13,7 px) con menos saltos (3,7 % contra 5,6 %); a RTT 150 baja los saltos de 12,2 % a 3,3 % con +2,7 px y +5 golpes mal vistos de 248 (≈ 2 puntos); a RTT 250 equivale a B. **Es la mejor relación suavidad/precisión medida**, pero sigue sin mejorar la precisión: la reduce un poco a cambio de suavidad.

## 4. Alternativas estructurales evaluadas
**Interpolación del rival (estados autoritativos, retraso 100 o 60 ms).** Implementada en el banco (`interpAt`: reloj del servidor = llegada − percentil 10 del desfase, sin extrapolar). Resultado en toda la tabla de §3: suavidad ≈ B, distancia a la verdad peor que B, golpes mal vistos iguales o peores, contacto de proyectiles propios 15 % a RTT 250 (A 62 %, B 33 %). Motivo: muestra al rival en el pasado (≈ ida + retraso), justo lo contrario de lo que necesita quien ataca. **Descartada.**

**Compensación de latencia en el servidor** (el servidor evalúa el golpe contra la posición del objetivo de hace L = min(RTT del atacante + 100 ms, tope)). Estimada de forma **contrafactual** con las posiciones reales del servidor (Tabla V2; no se implementó porque exige tocar la regla de impacto de `Match`). Con tope 200 ms y RTT 250 cambia ≈ 7 % de los golpes **en ambos sentidos** (en la corrida del barrido ganó 11 y perdió 6 de 251; en la repetición ganó 4 y perdió 15 de 254): el efecto neto es del orden del ruido y la víctima recibiría golpes estando en promedio 7–53 px fuera de alcance (p95 hasta 120 px). Sube la injusticia para quien esquiva sin una mejora medible para quien ataca. **Descartada con estos datos.**

**Proyectiles.** El contacto visible de los proyectiles propios (n = 39–55) a RTT 150: A 56 % · B 33 % · C 27 % · I 25 %; a RTT 250: A 62 % · B 33 % · C 28 % · I 15 %. **Ninguna estrategia alternativa mejora a A.** Mientras el rival se dibuje en un lugar distinto del que usa el hit-test, el proyectil no puede «tocarlo»; solo se corrige acercando el hit-test al dibujo (que es lo que hace A, a costa de los saltos) o reduciendo el RTT.

**Rollback (GGPO) y frameworks (Colyseus/Nakama), WebRTC:** se mantiene lo ya documentado en `AUDITORIA_MULTIJUGADOR.md` §9: no atacan la causa (RTT) y cambian el modelo de autoridad o añaden costo.

## 5. Auditoría del sistema actual (resumen; detalle en v0.8.6/v0.8.7)
- Servidor autoritativo a 60 Hz, estados cada 3 ticks (20/s), `pin` de entradas del rival, predicción del jugador **y** del rival con la última entrada conocida, reconciliación con `importState` + rehacer pasos y absorción gradual (`absorb`, tope 8 px/paso, `snapAt` 220).
- **Defecto de diseño conocido y ya documentado** (v0.8.7 §5): `absorb()` mezcla estado simulado y estado visible; las habilidades del rival no se predicen. Es la causa de los saltos «cuando el rival cambia de dirección o usa una habilidad». **Medido: pasar a replay puro sin `absorb` no resuelve nada** (coincidencia de golpes 89 → 90 %, p99 de velocidad 756 → 4735 px/s). Separar estado simulado y estado de vista es el trabajo de arquitectura que *podría* dar el último 10–20 % de limpieza visual, pero los datos de §3–§4 indican que el límite lo pone el RTT, no esa mezcla; no se justifica ahora.
- Colisiones/columnas: el filtro respeta paredes y columnas (prueba unitaria en las 3 arenas); en Ruinas el % de saltos de A (15 %) es el más alto por el rodeo de columnas.
- Habilidades de desplazamiento: llegan tarde (no se predicen) y son el origen de los picos; el filtro las trata con una constante corta (`notifyDisplacement`), con arrastre medido 17–66 px (B).

## 6. Rendimiento
- **Servidor** (los 22 + 6 combates del barrido): tick medio 50–140 µs a 60 Hz (presupuesto 16 700 µs), **0 pasadas tardías** en todas las corridas, 20 estados/s estables; carga: 2 % de un núcleo por partida y ≈ 53–64 MB (`docs/LOAD_TEST_v0.8.txt`). El servidor **no es** el cuello de botella.
- **Cliente:** en tus datos reales (v0.8.5) el panel mostró 36–42 FPS con cuadro p50 de 23–25 ms: es lo típico de un navegador **sin aceleración por hardware** o de una GPU muy débil. No es la causa de los saltos (Tablas 3 y 7 de la auditoría) pero agrava el pico. La página de latencia v2 lo detecta (línea «Gráficos») y, si dice «POR SOFTWARE», activar «Usar aceleración gráfica cuando esté disponible» en `chrome://settings/system` es gratis y debería llevar el juego a 60 FPS. **No lo pude comprobar en tu equipo.**
- No se tocó calidad gráfica, animaciones ni sonido.

## 7. Qué se agregó al juego en v0.8.8 (todo apagado por defecto)
- `?suav=auto` (o `?suav=d`): estrategia D (`autoT(RTT)`; cambios de la constante ≤ 40 ms por segundo para que no se note).
- **Guarda de clasificatorias:** `effectiveSmooth(search, kind)`; en ranked el panel `?netdebug=1` muestra «FORZADO: clasificatoria».
- `tests/netcombat.ts`: estrategias `D`, `I`, `J`, variable `STALL=pct,ms`, contrafactual de compensación. 3 pruebas unitarias nuevas (310 en total) y 3 comprobaciones nuevas del navegador (`suavizado.py` 19/19).
- `tools/latencia/latencia.html` v2 (WebSocket real + detección de dibujado por software).
- Sin cambios en servidor, protocolo, simulación, validaciones, límites ni claves.

## 8. Conclusión elegida: **B — mejoró lo que se puede mejorar con código, pero hace falta probar un servidor geográficamente más cercano**
**Por qué no A:** el código solo mueve el punto de equilibrio suavidad/precisión; con tu RTT (272–340 ms a Ohio) cualquier opción cuesta precisión o deja saltos (§3). No puedo decir «solucionado».
**Por qué no C:** la reconstrucción de la sincronización (interpolación y compensación) se evaluó y no mejora el resultado (§4).
**Por qué no D:** hay una palanca clara y barata que falta probar (la distancia).
**Evidencia que justifica gastar:** la dosis–respuesta de §3: bajar de 300 ms a ≤ 100 ms de RTT pasa de 29 % a ≈ 5 % de cuadros con salto y de ≈ 11 % a ≈ 1,6 % de golpes mal vistos **sin ningún filtro** (el único cambio que mejora precisión y suavidad a la vez).
**Lo que NO sé (y define el gasto):** cuál será tu RTT real a São Paulo. Con una parte del RTT puesta por tu conexión (Wi-Fi/datos móviles), mover el servidor puede dar 150 ms en vez de 300 o 60 ms. Por eso **primero medí** (§2): si la mediana WebSocket a Render es ≥ 150 ms y la HTTP a São Paulo es ≤ 100 ms, la mudanza se justifica.
**Opciones (de `AUDITORIA_MULTIJUGADOR.md` §8; precios de terceros sin reverificar, no se contrató nada):** Linode/Akamai São Paulo Nanode 1 GB ≈ US$ 7/mes (precio oficial, por hora; se destruye al terminar); AWS Lightsail São Paulo ≈ US$ 5/mes (anuncio reciente, confirmar); Oracle Cloud Always Free (US$ 0, pero pide tarjeta de verificación y la capacidad de São Paulo no está confirmada). El servidor es Node + `ws` y corre en cualquier VPS (solo cambian la URL `wss://` y `ALLOWED_ORIGINS`; necesita un proxy TLS). **Nada se hace sin tu autorización.**

## 9. Límites de este trabajo
Sin mediciones de Argentina, sin humanos, sin celular físico, sin GPU, sin servidor desplegado (el servidor valida el origen y no se evitó). Las comparaciones de §3 son entre estrategias bajo el mismo conductor automático. Una corrida de Ruinas (v0.8.7) con 54 % de saltos incluso en A sigue sin explicar (`KNOWN_ISSUES.md`). El contrafactual de compensación es una estimación (no mueve la posición del atacante ni modela proyectiles).

## 10. Reproducir
```bash
npx tsx --test tests/viewfilter.test.ts
JSON=1 TAG=x npx tsx tests/netcombat.ts warrior warrior coliseum 125 12 125 12 40     # clases, arena, ida/jitter A y B, segundos
STALL=2,150 COLUMN=1 ABIL=1 RECONNECT=1 FRAMEJ=AB …                                    # variantes
python3 -I tests/browser/suavizado.py                                                  # build y build:server antes
```
Datos crudos: `docs/auditoria_datos/combate_v088/` (`barrido/`, `estrategia_D/`, tablas `.md`).
