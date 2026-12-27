# Rendimiento del combate: antes y después (renderizado por software, sin GPU)

Medido con `tests/browser/perf_combat.py` (8 s por caso, Chrome con SwiftShader). Antes = commit `5b48a67`; después = compilación con arenas, VFX y HUD nuevos. Las cifras absolutas **no** valen para un teléfono ni una GPU: sólo se comparan entre sí.

| Arena / calidad | FPS antes → después | update ms | render ms | Heap JS MB | Texturas MB (est.) | Texturas | Carga s |
|---|---|---|---|---|---|---|---|
| coliseum/high | 18.8 → 20.1 | 0.74 → 0.72 | 2.07 → 2.33 | 152 → 160 | 100 → 110 | 180 → 191 | 10.2 → 9.4 |
| coliseum/low | 20.2 → 21.4 | 0.85 → 0.71 | 2.34 → 2.37 | 150 → 157 | 100 → 110 | 180 → 191 | 9.6 → 8.9 |
| ruins/high | 17.7 → 18.8 | 0.97 → 0.98 | 2.57 → 2.93 | 161 → 149 | 104 → 107 | 185 → 191 | 10.5 → 9.4 |
| ruins/low | 20.1 → 21.9 | 0.95 → 0.77 | 2.60 → 2.38 | 159 → 151 | 104 → 107 | 185 → 191 | 10.1 → 9.2 |
| sanctuary/high | 18.5 → 17.7 | 0.86 → 1.01 | 2.16 → 2.98 | 152 → 155 | 104 → 108 | 184 → 188 | 10.7 → 9.9 |
| sanctuary/low | 20.9 → 19.8 | 0.89 → 0.88 | 2.55 → 2.55 | 155 → 149 | 104 → 108 | 184 → 188 | 9.3 → 9.7 |
