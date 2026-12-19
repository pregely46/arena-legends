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
| Variante (Guerrero vs Guerrero, RTT 250) | Golpes emparejados | La simulación del cliente coincide con el servidor | Eventos tardíos (golpes tardíos) | Saltos espurios (estrategia A) | Velocidad p99 | Dibujado vs verdad al llegar mi acción |
|---|---|---|---|---|---|---|
| Actual (`absorb`: corrección repartida en pasos) | 252 | 89 % | 300 (51) | 24.5 % | 756 | 36.2 px |
| Replay puro (`snapAt = 0`: corrección entera de golpe) | 244 | 90 % | 303 (61) | 13.4 % | 4735 | 32.8 px |
