# Rendimiento — personajes y muñeco (paquete 08), antes y después

Render por software (SwiftShader, sin GPU): sólo sirve para comparar antes/después, **no** son FPS reales de un teléfono. Antes = `0f624ec` (construido con los mismos audios privados, no versionados, para que sea comparable); después = esta versión. 6 s por escenario (`tests/browser/perf_combat.py`).

| Escenario | FPS antes | FPS después | render ms antes→después | heap MB antes→después | texturas MB antes→después |
|---|---|---|---|---|---|
| coliseum/high | 18.84 | 18.79 | 2.66→2.99 | 154.47→153.03 | 107.47→107.47 |
| coliseum/low | 20.03 | 19.43 | 2.79→3.06 | 148.15→155.12 | 107.47→107.47 |
| ruins/high | 17.95 | 17.76 | 3.18→3.17 | 155.33→162.53 | 109.83→109.83 |
| ruins/low | 19.54 | 19.76 | 3.12→3.1 | 158.98→156.71 | 109.83→107.24 |
| sanctuary/high | 17.91 | 17.55 | 2.95→2.94 | 152.7→157.1 | 107.5→107.5 |
| sanctuary/low | 19.79 | 19.31 | 2.76→2.73 | 152.42→149.93 | 107.5→107.5 |

Lectura: FPS, tiempo de render, heap y memoria de texturas equivalentes (los atlas tienen las mismas medidas; el muñeco se carga sólo en entrenamiento, +17 KB). Las diferencias de unas décimas de FPS están dentro del ruido de la medición por software. Descarga: HTML único `dist/index.html` 43.812 KB → 44.501 KB (+≈0,7 MB: atlas WebP con más detalle de material y el atlas del muñeco); los sprites suman lo mismo (19 MB). Sin verificar en teléfono ni GPU reales.
