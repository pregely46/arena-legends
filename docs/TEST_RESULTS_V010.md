# Resultados de pruebas v0.10.0-beta

Entorno: contenedor Linux sin GPU (Chromium/WebKit de Playwright, WebGL por software ≈15 fps), sin teléfono, sin iPhone, sin altavoces, sin jugadores humanos. «Verificado» = prueba automática pasada o captura revisada por la IA; **no** significa «se siente bien» ni «60 FPS».

## Línea base → final
| Prueba | Base v0.9 | v0.10 | Nota |
|---|---|---|---|
| `tsc --noEmit` | limpio | limpio | |
| Unitarias (`npm test`) | 319 | **320/320** | +1: capas de audio v0.10 (sin tonos de juguete) |
| `tests/db/run.sh` | 73 | **73** | sin cambios de SQL |
| `accounts.e2e.ts` | 51 | **51** | |
| `keyboard.py` | 31 | **31** | recorrido del lobby adaptado |
| `extremes.py` | 24 | **24** | ver «Pruebas ajustadas» |
| `skin.py` | 11 | **11** | |
| `ranked.py` | 23 | **23** | |
| `touch.py` | 61 | **62** | +7 de navegación nueva, −6 de botones que ya no existen (Perfil/Logros/Configuración se prueban por tarjeta, Misiones→Logros y engranaje) |
| `teams.py` | 46 | **46** | |
| `meta.py` | 36 | **36** | |
| `audio.py` | 20 | **20** | 86 muestras decodificadas |
| `shop.py` | 46 | **46** | entradas por Colección/Tienda del lobby |
| `sprites.py` (--dev) | 52 | **52** | |
| `roster.py` (--dev) | 46 | **46** | |
| `webkit_ios.py` | 7 | **7** | |
| `webkit_shop.py` | 9 | **9** | |
| `online.py` | 38 | **38** | |
| `accounts.py` | 32 | **32** | |
| `webkit_online.py` | 12 | **12** | |
| `suavizado.py` | 19 | **19** | |
| `pwa.py` | 42 | **42** | |
| `pwa_pages.py` | 25 | **25** | (una primera ejecución falló con «Connection reset» del servidor local; repetida: 25/25) |
| `extremes.py` (ejecución final tras los ajustes) | 24 | **24/24** | |
No se ejecutaron: `online_real.py` y `pwa_live.py` (contra la página pública, que aún es la v0.9; se corren tras publicar la beta), Supabase en vivo (el entorno no lo permite).

## Pruebas ajustadas (criterio intacto, mecanismo nuevo) — detalle honesto
- **Lobby:** los botones PERSONAJES/PERFIL/DESAFÍOS/LOGROS/CLASIFICACIÓN/CONFIGURACIÓN/TIENDA/GUARDARROPA/ONLINE/CLASIFICATORIA ya no existen como botones del menú; se llega por navegación lateral, tarjeta de perfil, engranaje, modo + JUGAR. `keyboard.py`, `touch.py`, `shop.py`, `webkit_shop.py`, `online.py`, `suavizado.py`, `accounts.py`, `webkit_online.py` cambiaron **cómo llegan** a cada pantalla, no qué verifican. Los toques ahora usan el centro del objeto (los ítems del lobby tienen el origen en el borde izquierdo).
- **`pwa.py`:** «el HTML no lleva sprites en base64» ahora permite ≤6 WebP (los renders de luchador del lobby, ≈0,1 MB) y sigue exigiendo < 14 MB; el aviso en inglés espera primero el aviso «listo sin conexión», igual que el paso de Android (antes dependía del orden de llegada).
- **Reinicios sin fugas (`extremes.py`, `sprites.py`):** la primera versión de la prueba medía mientras el reinicio asíncrono estaba a mitad de camino y, en este entorno lento, una partida podía terminar sola por KO y abrir `results` (42 textos vivos). Una medición controlada dio **170→170 texturas** (12 reinicios) y **175→176** (10 reinicios): **no hay fuga**. Ahora se espera a que exista la partida nueva y se cierra `results` si se abrió. El criterio (≤ +2 texturas, ≤ +5 objetos) no cambió.

## Tamaño y rendimiento (medidos)
| | v0.9 base | v0.10 | Δ |
|---|---|---|---|
| HTML único `dist/index.html` | 33 954 KB | 35 221 KB | **+3,7 %** |
| PWA total (`dist-pwa`) | 30,83 MB | 32,13 MB | **+4,2 %** |
| PWA `index.html` | 10,62 MB | 11,92 MB | +12,2 % (audio +1,1 MB; los sprites no cambian) |
| Arranque hasta el menú (software, archivo local) | 2,1 s | 2,0 s | ≈ igual |
| Fotograma del menú (software) | 78,6 ms medio | 45,7 ms medio | menos trabajo (ya no hay 2 luchadores animados rotando) |
| Fotograma del combate (software) | 63,5 ms medio | 58,7 ms medio | ≈ igual |
Presupuesto del prompt: +10–15 % de primera carga → cumplido (+3,7/+4,2 %). Los ms son de renderizado **por software** y sólo sirven para comparar versiones; **no** son FPS de un teléfono ni de una GPU.

## Capturas (reales, Chromium; `docs/screenshots_v0.10/`)
Lobby (6 luchadores), Luchadores, Misiones, Competición, Tienda, Guardarropa, Configuración, Perfil, Precombate, Combate (3 arenas y Guerrero vs Mago), Logros, Online. Generadas con `tools/capture/shots_v010.py` y `shots_v010_set.py`. Revisadas por la IA contra las referencias: ver diferencias en `docs/REDISENO_AUDIOVISUAL_V010.md`.

## Seguridad
El HTML compilado contiene 0 apariciones de `sb_secret_` / `service_role`. No se tocaron servidor, protocolo, SQL, RLS, límites, lista de orígenes ni validaciones.
