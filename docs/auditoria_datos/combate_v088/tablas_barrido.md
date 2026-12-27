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
