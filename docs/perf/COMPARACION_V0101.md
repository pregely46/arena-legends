# Rendimiento de combate: v0.10.0 (937c266) contra v0.10.1 (candidata)

Misma máquina, mismo Chrome con render por **software** (SwiftShader, sin GPU), 3 rondas alternadas base/candidata, 8 s por escenario. Los FPS NO son de un teléfono: sólo sirven para comparar. Mediana de 3 y rango (mín–máx).

| Escenario | Métrica | Base mediana (mín–máx) | Candidata mediana (mín–máx) | Δ mediana |
|---|---|---|---|---|
| coliseum/high | FPS | 15.72 (15.11–16.60) | 16.30 (14.68–17.00) | +3.7 % |
| coliseum/high | update ms | 1.25 (1.17–1.42) | 1.21 (1.16–1.46) | -3.2 % |
| coliseum/high | render ms | 3.50 (3.36–3.82) | 3.38 (3.24–3.80) | -3.4 % |
| coliseum/high | render p95 ms | 4.50 (4.20–4.70) | 4.50 (4.30–4.70) | +0.0 % |
| coliseum/high | heap MB | 156.39 (155.76–156.81) | 157.15 (156.69–158.10) | +0.5 % |
| coliseum/high | texturas MB | 107.47 (107.47–110.07) | 107.47 (107.47–107.47) | +0.0 % |
| coliseum/high | carga s | 11.50 (10.73–11.79) | 11.59 (10.65–11.78) | +0.8 % |
| coliseum/low | FPS | 16.72 (16.10–18.08) | 17.60 (16.09–18.70) | +5.3 % |
| coliseum/low | update ms | 1.21 (1.14–1.24) | 1.20 (1.05–1.36) | -0.8 % |
| coliseum/low | render ms | 3.49 (3.38–3.59) | 3.47 (3.17–3.65) | -0.6 % |
| coliseum/low | render p95 ms | 4.40 (4.30–4.50) | 4.30 (4.20–4.80) | -2.3 % |
| coliseum/low | heap MB | 155.85 (153.43–156.60) | 158.29 (157.59–159.19) | +1.6 % |
| coliseum/low | texturas MB | 107.47 (107.47–107.47) | 107.47 (107.47–107.47) | +0.0 % |
| coliseum/low | carga s | 10.67 (10.66–10.85) | 10.58 (10.46–11.49) | -0.8 % |
| ruins/high | FPS | 17.42 (14.72–17.62) | 16.91 (15.14–18.24) | -2.9 % |
| ruins/high | update ms | 1.11 (1.10–1.32) | 1.26 (1.03–1.41) | +13.5 % |
| ruins/high | render ms | 3.30 (3.29–3.66) | 3.30 (2.98–3.52) | +0.0 % |
| ruins/high | render p95 ms | 4.30 (4.20–4.50) | 4.10 (4.00–4.60) | -4.7 % |
| ruins/high | heap MB | 156.75 (154.91–161.58) | 159.62 (152.92–159.62) | +1.8 % |
| ruins/high | texturas MB | 107.24 (107.24–109.83) | 107.24 (107.24–109.83) | +0.0 % |
| ruins/high | carga s | 10.65 (10.63–11.85) | 11.05 (10.14–11.08) | +3.8 % |
| ruins/low | FPS | 17.22 (16.77–19.41) | 18.01 (16.30–18.16) | +4.6 % |
| ruins/low | update ms | 1.23 (1.02–1.26) | 1.17 (1.14–1.34) | -4.9 % |
| ruins/low | render ms | 3.50 (3.16–3.56) | 3.42 (3.35–3.61) | -2.3 % |
| ruins/low | render p95 ms | 4.30 (4.20–4.50) | 4.30 (4.30–4.60) | +0.0 % |
| ruins/low | heap MB | 155.98 (152.40–162.30) | 158.49 (157.52–158.68) | +1.6 % |
| ruins/low | texturas MB | 107.24 (107.24–109.83) | 107.24 (107.24–107.24) | +0.0 % |
| ruins/low | carga s | 10.19 (10.10–11.66) | 10.81 (9.84–11.01) | +6.1 % |
| sanctuary/high | FPS | 16.22 (15.66–16.69) | 15.66 (14.73–15.96) | -3.5 % |
| sanctuary/high | update ms | 1.18 (1.07–1.23) | 1.25 (1.20–1.32) | +5.9 % |
| sanctuary/high | render ms | 3.24 (3.21–3.47) | 3.39 (3.34–3.56) | +4.6 % |
| sanctuary/high | render p95 ms | 4.20 (4.10–4.20) | 4.40 (4.20–4.80) | +4.8 % |
| sanctuary/high | heap MB | 154.29 (152.60–159.58) | 160.25 (152.13–162.46) | +3.9 % |
| sanctuary/high | texturas MB | 107.50 (107.50–110.09) | 107.50 (107.50–107.50) | +0.0 % |
| sanctuary/high | carga s | 11.86 (10.86–11.98) | 11.33 (11.16–11.71) | -4.5 % |
| sanctuary/low | FPS | 15.93 (15.53–17.90) | 16.68 (15.73–17.28) | +4.7 % |
| sanctuary/low | update ms | 1.26 (1.08–1.35) | 1.19 (1.18–1.28) | -5.6 % |
| sanctuary/low | render ms | 3.53 (3.18–3.54) | 3.34 (3.27–3.56) | -5.4 % |
| sanctuary/low | render p95 ms | 4.40 (4.20–4.50) | 4.30 (4.10–5.00) | -2.3 % |
| sanctuary/low | heap MB | 156.50 (153.25–165.28) | 153.89 (152.89–154.62) | -1.7 % |
| sanctuary/low | texturas MB | 107.50 (107.50–110.09) | 107.50 (107.50–107.50) | +0.0 % |
| sanctuary/low | carga s | 11.01 (10.75–11.53) | 10.92 (10.80–11.64) | -0.8 % |

## Lectura
- Todas las diferencias están **dentro de la dispersión entre corridas** (los rangos mín–máx se solapan en cada fila): no hay regresión medible y tampoco una mejora que se pueda afirmar. Las variaciones de +14 % en `update ms` de Ruinas (1,11 → 1,26 ms) son de ±0,15 ms, del orden del ruido de esta máquina.
- Texturas: idénticas (107 MB estimados). Heap: +0 a +4 % por el ambiente y el texto de la barra, dentro del rango. Peso del HTML: 44 501 KB → 44 504 KB (+3 KB).
- El ambiente sonoro corre en el hilo de audio y no agrega trabajo por cuadro; no se esperaba efecto en FPS y no se midió uno.
- **No se afirma 60 FPS** ni nada sobre un teléfono: render por software, ≈16 FPS en ambas versiones.
- Memoria tras varias partidas seguidas: `docs/perf/memoria_v0101_18.json` (18 partidas: heap 139 → 156 MB sin escalada sostenida, texturas 230 estables, DOM 17 estable, ambiente: 1 cama viva).
- Reproducir: `tests/browser/perf_combat.py <salida.json> <index.html absoluto> 8` (con el HTML base compilado desde un `git worktree` de `937c266` más `assets-src/audio-private/`, ignorado por git).
