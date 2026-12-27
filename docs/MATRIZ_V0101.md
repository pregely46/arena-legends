# Matriz de requisitos — v0.10.1 (pulido del combate)

Base: commit `937c266` (rama `claude/arena-legends-v0.8-online`), beta publicada `v0.10.0-beta+937c266`, raíz de Pages `v0.9.0+66dbbfc` (índice sha256 `ea1128868b45…`, verificado contra la página real el 2026-12-27). El juego conserva los seis luchadores, sus atlas y la simulación sin cambios.

Estados: `ya cumplido` · `pendiente` · `en curso` · `verificado` · `bloqueado` · `no aplica` · `descartado por evidencia`.
Las columnas «evidencia» apuntan a archivos del repositorio; lo que no se pudo medir aquí (GPU real, teléfono, oído humano) figura como **limitación**, no como cumplido.

| ID | Obligación | Componente | Línea base | Acción v0.10.1 | Prueba / evidencia | Estado | Limitación |
|---|---|---|---|---|---|---|---|
| BASE-01 | Registrar commit, rama, beta y raíz reales | repo / Pages | HEAD `937c266`; raíz y beta verificadas | Sin cambios | este archivo; `HANDOFF.md` | verificado | — |
| BASE-02 | Línea base reproducible (reposo y combate activo, 3 arenas, 3 tamaños) | `tools/capture/baseline_combate.py` | 27 capturas `base_*` | Script nuevo + capturas candidatas | `docs/screenshots_v0.10.1/` | verificado | sin GPU: capturas con render por software; ±3 ticks de ruido de temporización |
| BASE-03 | Contrato: la simulación/servidor/red/economía no cambian | `src/sim server src/net supabase src/shop src/meta` | `git diff 66dbbfc HEAD` vacío | Repetido al cierre contra 937c266 (también assets/, i18n, db) | `docs/TEST_RESULTS_v0.10.1.txt` | verificado | — |
| ART-01 | Inventario funcional de arenas/luchadores/recursos (usados, no usados, licencia) | `docs/INVENTARIO_ARTE_V0101.md` | disperso en `COMBATE_V010.md` | Inventario consolidado | ese archivo | verificado | — |
| ART-02 | Coliseo legible: profundidad, columnas, emblema sin parecer peligro | `assets/arenas/coliseum`, `arenaLayers.ts` | ya con capas | Revisado con capturas y hoja de contacto: sin defecto concreto, **sin cambios** | `docs/screenshots_v0.10.1/` | descartado por evidencia (no hay mejora demostrable) | juicio estético humano pendiente |
| ART-03 | Ruinas: sólido vs. decorativo claro; revisar corridas junto a columnas | `ruins`, `nav`/render | geometría desde `ARENAS` | Análisis render/sim/red hecho; causa en simulación NO determinada, sin cambios | `docs/HALLAZGOS_V0101.md` H-01 | verificado (análisis) · hallazgo abierto | no se cambian reglas ni red |
| ART-04 | Santuario: frío, contraste, cristales sin sugerir mecánicas | `sanctuary` | capas + partículas | Revisado: efectos fríos con menos contraste sobre hielo, visibles; sin cambios | `hoja_habilidades_sanctuary.webp` | descartado por evidencia | juicio humano pendiente |
| ART-05 | Calidad baja conserva identidad | `ambienceLevel()` | niveles 0/1/2 | Medido high/low en las 3 arenas (render y FPS equivalentes); identidad visual no juzgada por persona | `COMPARACION_V0101.md` | verificado (medición) | juicio humano pendiente |
| ART-09 | Respaldo si falta arte opcional de arena | `combatArt.ts` | carga con respaldo procedural | Prueba de respaldo | `tests/art.test.ts` (existente) | ya cumplido | — |
| ART-10 | No usar a la fuerza los recursos descartados del pack 06 | docs | descartados en `COMBATE_V010.md` | Registro de rechazados | `INVENTARIO_ARTE_V0101.md` | verificado | — |
| CHAR-01 | Los seis luchadores se conservan (sin remodelar) | `assets/sprites` | atlas v0.10 | Sin cambios: `git diff 937c266..HEAD -- assets` vacío | `TEST_RESULTS_v0.10.1.txt` | verificado | — |
| CHAR-02 | Ficha de eventos confirmados por clase | `docs/FICHAS_HABILIDADES_V0101.md` | no existía | Generada desde `config.ts` | `tools/docs/fichas_habilidades.ts` | verificado | — |
| CHAR-03 | Sin mecánicas nuevas | `src/sim` | — | Diff vacío | BASE-03 | verificado | — |
| FX-01..12 | Efectos fieles a la simulación, sin efectos pegados, áreas visibles | `vfx.ts` | atlas fx v0.10 | Hojas de contacto 6×6 por arena: sin defecto concreto, sin cambios | `docs/screenshots_v0.10.1/hoja_habilidades_*.webp` | verificado (revisión visual, sin cambios) | revisión visual, no medida; sin persona que lo juzgue |
| HUD-01 | Íconos de habilidad vuelven al tamaño base (6 clases, teclado y táctil) | `hud.ts` | corregido en v0.10 | Regresión | `hud_icons.py` (55) | verificado (2dda5b3) | — |
| HUD-02 | Barras de vida veraces | `hud.ts` | — | Revisado en capturas (vida = hp/maxHp en el código) | capturas | verificado | — |
| HUD-03 | Sin claves crudas (`CLS.DUMMY.NAME`) | i18n | corregido en v0.10 | Regresión | `tests/i18n.test.ts` | verificado (2dda5b3) | — |
| HUD-04 | Texto de lanzamiento no tapa la etiqueta TÚ/IA | `hud.ts` | se superponía | Texto al costado de la barra | `tests/browser/cast_label.py` (25; falla con HUD previo) | verificado | — |
| INPUT-01/02 | Zonas táctiles y teclado intactos | `touch*.ts` | — | Regresión | `touch.py` (62), `keyboard.py` (31) | verificado (2dda5b3) | sin teléfono real |
| FLOW-01..04 | Precombate/resultados honestos; recompensa una sola vez | `scenes/*` | — | Regresión | `meta.py`, `ranked.py`, `shop.py` | verificado (2dda5b3) | — |
| AUDIO-01 | Sólo audio original/autorizado | `audio.ts` | muestras derivadas + síntesis | Ambiente 100 % sintetizado (sin archivos) | `ASSET_LICENSES.md` | verificado | — |
| AUDIO-02 | Capas separadas ambiente/UI/combate | `audio.ts` | sfx/music | `ambBus` propio colgado de la mezcla general | `tests/browser/ambience.py` | verificado | — |
| AUDIO-03 | Respeta volúmenes del usuario | `audio.ts` | master/music/sfx | El ambiente sigue «efectos»; con 0 queda en 0 | `ambience.py` | verificado | — |
| AUDIO-04 | Ciclo de vida: reanudar, pestaña oculta, salida del combate | `audio.ts` | — | Corte con pestaña oculta y al salir; 8 reentradas sin acumular | `ambience.py` (23) | verificado | — |
| AUDIO-05 | Ambiente por arena sin tapar señales de hechizos | `audio.ts` | silencioso | Coliseo/Ruinas/Santuario; niveles medidos −35…−40 dBFS RMS, pico < −24 | `ambience.py` | verificado (instrumental) | **no se afirma cómo suena**: falta escucha humana |
| AUDIO-06 | Muestras para evaluación humana | `tools/audio/capturar_ambiente.py` | — | 3 WAV (nivel real y normalizado) entregados en el chat, no versionados | informe | verificado (entrega) | — |
| PERF-01..03 | Medianas, dispersión, memoria tras varias partidas | `tests/browser/perf_combat.py`, `memoria.py` | `docs/perf/` | 18 partidas: heap 139→156 MB, texturas 230 estables, DOM estable | `docs/perf/memoria_v0101*.json` | verificado | render por software, no teléfono |
| PERF-04 | Sin prometer 60 FPS; comparación antes/después con repeticiones | `docs/perf/COMPARACION_V0101.md` | — | 3 rondas alternadas, medianas y rangos: diferencias dentro del ruido | ese archivo | verificado | render por software (~16 FPS) |
| PWA-01..04 | Manifiesto, ámbitos, cachés, offline, actualización | `pwa*.ts`, `sw.template.js` | 42 + 25 | Regresión | `pwa.py`, `pwa_pages.py` | verificado (2dda5b3) | — |
| I18N-01 | Todo texto por `t()`, 6 idiomas | `src/i18n` | — | Sin textos nuevos fuera de `t()` | `npm test` | verificado (2dda5b3) | — |
| A11Y-01 | Contraste y no depender sólo del color | HUD | — | Revisión: etiquetas TÚ/IA con forma distinta (▼/◆) y texto; sin lector de pantalla | capturas | verificado (parcial) | sin lector de pantalla real |
| NET-01/02 | Red y servidor intactos | `src/net`, `server` | — | Diff vacío + `online.py` (38) | BASE-03 | verificado (2dda5b3) | — |
| QA-01 | Batería completa sobre la versión final | todo | línea base v0.8 | Re-ejecutar tras el último cambio | `docs/TEST_RESULTS_v0.10.1.txt` | verificado | — |
