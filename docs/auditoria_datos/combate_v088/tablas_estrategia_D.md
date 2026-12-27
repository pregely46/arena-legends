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
