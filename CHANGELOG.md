# CHANGELOG

## v0.10.1-piloto — piloto de música, animación y sonido de combate (2026-12-27, SIN publicar) — ver `docs/PILOTO_MUSICA_COMBATE.md`
- **Compilación aislada** `node scripts/build.cjs --pilot` → `dist-piloto/` (selector temporal **Original / Piloto**, mismo combate: Guerrero vs Arquero, Coliseo). Ninguna otra compilación incluye nada del piloto ni la pista candidata (0 apariciones en `dist/`).
- **Música candidata** (adjunto de Mauro, procedencia por confirmar): copia de bucle FLAC (salto de unión 0,0303 → 0), `AudioBufferSourceNode` en bucle exacto, una sola instancia (revancha/menú), respeta Música/Efectos.
- **Tres variantes (A/B/C) del ataque básico de Guerrero y Arquero:** gesto (poses ya horneadas del atlas + capa ligera de transformación del sprite + forma del tajo/fogonazo) y sonido propio; nunca repite la misma seguida; un sonido por evento confirmado; silbido de flecha en vuelo, impacto, guardia y choque con columna distintos; 3 reacciones de voz sintetizadas por luchador (20 %, ≥1,5 s).
- **Sin cambios** en simulación, daño, tiempos, rango, IA, red, cuentas, economía ni datos (paridad: 534 eventos idénticos entre Original y Piloto). Nuevo: `src/game/pilot*.ts`, enganches mínimos en `fight.ts`/`audio.ts`/`atlasSkin.ts`/`vfx.ts`, `tests/pilot.test.ts` (9) y `tests/browser/piloto.py` (43), herramientas de clips/catálogo/gestos.

## v0.10.1 (beta) — pulido del combate con evidencia (2026-12-27) — ver `docs/MATRIZ_V0101.md`
- **Ambiente sonoro por arena** (sintetizado, sin archivos): Coliseo (público lejano y brasas), Ruinas (viento y hojas), Santuario (aire frío). Bus propio que sigue el volumen de «efectos»; se corta al salir, con la pestaña oculta y con efectos en 0. Verificación instrumental (`tests/browser/ambience.py`, 23); **sin escucha humana**. `docs/AUDIO_V0101.md`.
- **HUD:** el texto de la barra de lanzamiento («Bola de fuego 0.5s») va al costado de la barra y ya no tapa la etiqueta TÚ/IA (`tests/browser/cast_label.py`, 25; falla con el HUD anterior).
- **Pruebas/herramientas nuevas:** `memoria.py` (memoria tras N partidas), `stuck_columns.ts` (diagnóstico de la simulación, sólo lectura), `tools/capture/baseline_combate.py` y `hoja_habilidades.py`, `tools/docs/fichas_habilidades.ts`, `tools/audio/capturar_ambiente.py`.
- **Prueba cambiada:** `pwa.py` espera 15 s (antes 6 s) la pista de iPhone: fallaba también en `937c266` (2 de 3 corridas) porque el aviso de «sin conexión» ocupa los primeros ~8 s. Mismas comprobaciones.
- **Arenas y efectos:** revisión con capturas (base y hoja de contacto 6×6 por arena): sin defecto concreto, **no se tocó arte ni `vfx.ts`**.
- Rendimiento: sin diferencia medible (`docs/perf/COMPARACION_V0101.md`). Hallazgos abiertos (no corregidos a propósito): `docs/HALLAZGOS_V0101.md`.
- Sin cambios en simulación, servidor, protocolo, SQL, predicción, economía, controles ni cuentas (`git diff 66dbbfc HEAD -- src/sim server src/net supabase src/shop src/meta` vacío).

## v0.10.0 (beta) — personajes y muñeco con los materiales del paquete 08 (2026-12-27) — ver `docs/PERSONAJES_V010.md`
- **Atlas rehorneados** de Guerrero, Mago, Asesino, Arquero y Pícaro con mapas de rugosidad/metal y normales (`ARENA_AL8=1` en `tools/sprites/bake_char.py`; sólo el horneador usa reflejos, el juego sigue con WebP). Mejora clara en el Guerrero, leve en Pícaro/Arquero/Asesino, casi nula en el Mago. **El Bárbaro conserva el atlas anterior** (con el material nuevo el shader de equipo lo manchaba de azul). Manifiestos: 31 cotejados, 0 discrepancias.
- **Muñeco de entrenamiento** con las 8 vistas del pack (17 KB, carga diferida), manteniendo vida, hitbox, destello y barras.
- **Paquete 09:** son hojas de referencia, no modelos. Experimento con `bpy` sobre el Guerrero (piezas blindadas esqueletizadas) documentado y **descartado** por no ser perceptible en combate; ver el documento.
- Sin cambios en simulación, servidor, protocolo, SQL, predicción, economía, controles ni cuentas.

## v0.10.0 (beta) — renovación gráfica del combate: arenas, VFX y HUD (paquetes 06 y 07, 2026-12-27) — ver `docs/COMBATE_V010.md`
- **Error corregido: los íconos de habilidad crecían al terminar la recarga.** Causa real: el «pop» de disponibilidad animaba `scale` hasta 1,0 mientras el tamaño de la ranura se fijaba con `setDisplaySize(56)` (escala ≈0,44 sobre un PNG de 128 px); al terminar quedaban a tamaño nativo. Ahora el tamaño se fija por cuadro (`ICON_PX × popFactor`, 1,25→1 en 0,26 s) y vuelve exactamente a 56 px; en táctil el ícono mide siempre `r×1,55`. Prueba `tests/browser/hud_icons.py` (55 comprobaciones, 6 luchadores, PC y móvil emulado, varias recargas a la vez); reproduce el error en la compilación anterior.
- **Arenas con arte nuevo** (Coliseo, Ruinas, Santuario): base 1720×720, emblema, obstáculos dibujados con el radio físico, sombras, braseros/antorchas con llama animada, estandartes, capa de luz y partículas ambientales propias (polvo dorado / niebla y luciérnagas / nieve y destellos). Carga sólo la arena jugada; con calidad baja o «reducir efectos» se apaga la ambientación. Respaldo al escenario procedural. Geometría de la simulación intacta (prueba unitaria que cruza `ARENAS` con las piezas).
- **VFX con el atlas del paquete 07:** bola de fuego, orbe arcano, nova de hielo, escudo, tormenta, teletransportación, flecha inmovilizadora, tajos, humo, brasas; estelas de chispas para flechas y dagas. Sin cambios en daño, alcance, velocidad ni recargas.
- **HUD:** placa translúcida bajo la barra de habilidades. Los marcos `hud_*` del pack se convirtieron pero no se usan a propósito (evitar recargar de dorado).
- Pipeline `tools/assets/prepare_combat_art.py` (26 archivos WebP ≈0,9 MB); `perf_combat.py` y comparación antes/después en `docs/perf/`.
- Pruebas: 331 unitarias (+3 de arte de combate), `hud_icons.py` 55.
- Sin cambios en simulación, servidor, protocolo, SQL, predicción, economía, controles ni cuentas.

## v0.10.0 (beta) — integración gráfica completa con los 5 packs de ChatGPT (2026-12-27)
- **Pipeline** `tools/assets/prepare_art.py` (+`ids.json`): valida nombres, medidas y transparencias de los 149 recursos contra el código y escribe WebP optimizados (106 archivos, ≈5,4 MB; los PNG fuente NO se versionan). Informe: `tools/assets/prepare_report.json`.
- **Cliente** `src/game/artpacks.ts`: carga diferida con caché LRU (fondos 3, héroes/apariencias 5, ítems 28, retratos 8) y conteo de uso por escena; íconos, rangos y retratos se cargan al arrancar. Todo es opcional: si falta o falla, queda el arte anterior (respaldo procedural/atlas).
- **Build:** HTML único +≈7 MB (arte embebido en base64); la PWA lo saca a archivos `art/**?v=hash` (HTML 11,7 MB, SW cache-first, núcleo precacheado). `backgrounds.ts` queda reemplazado por `artpacks.ts`.
- **Fondos** por pantalla (lobby, luchadores, misiones, competición, tienda, perfil/ajustes/logros/tutorial/cuenta, versus, online, resultados victoria/derrota, carga) con velo más liviano cuando hay arte.
- **Íconos de habilidad (37), insignias de rango (7 + sin clasificar) y retratos (6 + muñeco)** reemplazan a los procedurales en HUD, selección, clasificación y perfil.
- **Lobby y «Luchadores»:** ilustración del héroe (clásico o con la apariencia equipada); con piezas sueltas equipadas se mantiene el sprite vivo para no engañar. Lobby: selector ‹ › entre apariencias ya compradas (usa el mismo `equip` de la tienda). Selección de combate: ilustración de ambos luchadores.
- **Tienda rediseñada con arte:** tarjetas más altas con ilustración y brillo de rareza; panel de detalle con selector «Ilustración | En combate» (la vista real del juego sigue disponible); respaldo a las tarjetas anteriores. Precios, economía y lógica de compra sin cambios.
- Pruebas: `tests/art.test.ts` (nombres, medidas, pesos, sin PNG), `shop.py` y `sprites.py` adaptadas sin bajar criterios (cuentan ilustraciones/caché de arte aparte). 328 unitarias.
- Sin cambios en simulación, servidor, protocolo, SQL, predicción, economía, controles ni cuentas.

## v0.10.0 (beta) — piloto de arte externo (2026-12-26)
- Fondo del lobby de arte original (`assets/ui/bg/bg_lobby.webp`, 1720×720, 153 KB) con carga bajo demanda y respaldo procedural; héroe apoyado en el suelo del arte.

## v0.10.0 (beta) — correcciones posteriores (2026-12-26)
- Corregido el texto crudo `CLS.DUMMY.NAME` en el modo entrenamiento (faltaban `cls.dummy.*` en los 6 idiomas); prueba nueva en `tests/i18n.test.ts`.
- Nuevo `docs/INVENTARIO_RECURSOS_GRAFICOS.md`: inventario de recursos gráficos para producir con ChatGPT. Arte congelado hasta recibirlos.

## v0.10.0 (beta) — Rediseño audiovisual — ver `docs/REDISENO_AUDIOVISUAL_V010.md`
- **Sistema de diseño** (`TOK`, botón primario ámbar/secundario oscuro, panel, `header`, `wallet`) y fondo «coliseo al atardecer» generado por código (`src/game/hallArt.ts`; 3 texturas: patio, armería, desenfocado). Sin recursos externos.
- **Lobby nuevo** (`menu.ts`): render grande del luchador, tarjeta de perfil/rango, navegación lateral (Luchadores, Colección, Competición, Misiones, Tienda), saldo, engranaje, selector de modo (Rápida/Clasificatoria/Entrenamiento/Online; se recuerda) y un único botón JUGAR. Se quitó la rotación de personajes y la tarjeta de desafíos del menú.
- **Luchadores, Misiones, Competición, Configuración, Perfil, Tienda/Colección** con el nuevo marco; Misiones con pestañas HOY / DE LA SEMANA y acceso a Logros; Competición con la escalera de rangos real y etiqueta «Contra IA · local»; Tienda con «Cómo ganar monedas» y «Mi colección ↔ Tienda». Ninguna regla, precio, catálogo ni economía cambió.
- **Renders de luchador en alta resolución** (`assets/heroes/*.webp`, `tools/sprites/extract_heroes.py`, +≈0,1 MB). No se regeneraron los atlas.
- **Audio:** cuenta regresiva con tambores graves y gong (sin pitidos agudos), hechizos del Mago (arcano, fuego, hielo, parpadeo, nova, escudo, aturdimiento) y sonidos de interfaz/compra/resultado sin tonos de juguete; 21 muestras derivadas de Kenney CC0 + ruido filtrado (`tools/audio/derive_v010.py`, +≈1,1 MB). Ver `docs/AUDIO_V010.md`. **No fue escuchado.**
- Pruebas adaptadas al lobby (los botones cambiaron de lugar, no los criterios): `keyboard.py`, `touch.py` (+7 comprobaciones: perfil, engranaje, Logros), `shop.py`, `webkit_shop.py`. +1 unitaria (320).
- Versión visible `v0.10.0-beta+<commit>`; HTML único +3,7 %, PWA +4,2 %. Sin cambios en simulación, servidor, protocolo, SQL, predicción ni validaciones.

## v0.9.0 — PWA instalable (Android/iPhone), uso sin conexión y base para Capacitor — ver `docs/PWA_V09.md`
- **Compilación `npm run build:pwa` → `dist-pwa/`:** `index.html` (≈10 MB: código + audio) + `assets/sprites/**` como **archivos** con `?v=<hash>` + `manifest.webmanifest` + `sw.js` + `icons/` + `splash/`. El HTML de un solo archivo (`npm run build`) **no cambia de comportamiento** (`__PWA__ = false`: sin service worker ni avisos).
- **Ícono propio** (`assets-pwa/icon.svg`, generador `tools/pwa/make_assets.py`): íconos 192/512, *maskable*, iOS 180, favicons, 34 pantallas de inicio de iOS (JPEG, 1,7 MB), íconos y pantallas de inicio de Android (Capacitor).
- **Pantalla completa:** `display: fullscreen`, horizontal, `viewport-fit=cover`, área segura (`env(safe-area-inset-*)`), barra de estado translúcida en iOS, Wake Lock durante el combate, bloqueo horizontal al estar instalada.
- **Service worker:** caché de aplicación por versión + caché de sprites por archivo (una actualización de código no vuelve a bajar los sprites); juego completo sin conexión (el online sigue necesitando internet); precarga en segundo plano (no con ahorro de datos/2G); no intercepta otros orígenes (WebSocket, Supabase).
- **Actualizaciones:** versión nueva en espera → aviso «ACTUALIZAR / AHORA NO» (nunca durante un combate); se aplica sola al abrir la app si ya estaba descargada; comprobación cada 30 min / al volver / al reconectar.
- **Instalación:** botón «INSTALAR» (Chrome/Android/PC, `beforeinstallprompt`) y pista «Compartir → Añadir a pantalla de inicio» (Safari de iPhone); «AHORA NO» silencia 7 días. Textos en 6 idiomas (`src/i18n/ui/pwa.ts`).
- **Capacitor:** `scripts/android-prepare.cjs` reutiliza `dist-pwa` (sin `sw.js` ni splash de iOS) → `dist-web/` (27,8 MB); `cap sync android` ejecutado sin errores; íconos/splash/fondo adaptable de Android con la marca; APK **sin compilar** (no hay SDK).
- `scripts/deploy-pages-beta.sh` publica `dist-pwa/` entero en `beta/` (la raíz no se toca).
- **Publicada en la raíz de GitHub Pages (autorizado 2026-12-19)** con respaldo de la v0.7 en `v0.7/` (y rama de respaldo), service workers y cachés separados por ámbito (raíz / `beta/`), `beta/` instalable como «ARENA LEGENDS β (prueba)», `scripts/deploy-pages-root.sh` y reversa `scripts/rollback-pages-root.sh` (+ `sw-killswitch.js`). Verificado: progreso de la v0.7 intacto al abrir la v0.9.0 (`pwa_pages.py` 25), PWA en vivo (`pwa_live.py` 8) y multijugador real contra Render sobre la página pública (`online_real.py` 15). Sin nuevas funciones del juego.
- Pruebas: +9 unitarias (319), nueva `tests/browser/pwa.py` (42 comprobaciones: manifiesto, SW, sin conexión, combate sin conexión, actualización, instalación, iPhone, idiomas, HTML de un solo archivo sin SW). Sin cambios de servidor, protocolo, simulación, validaciones, límites ni claves. Versión mostrada v0.9.0.

## v0.8.8 — Decisión estructural del multijugador, estrategia D automática y guarda de clasificatorias — ver `docs/FLUIDEZ_V08_8.md`
- **Evaluación estructural con datos** (`tests/netcombat.ts`: estrategias `I`/`J` de interpolación, `D` automática, `STALL=pct,ms`, contrafactual de compensación de latencia): ninguna alternativa mejora suavidad y precisión a la vez; no se reconstruye la sincronización. Barrido de RTT 50–300 ms, asimetría, jitter, «pérdida» emulada, clases a distancia y columnas.
- **Estrategia D (`?suav=auto`), apagada por defecto:** constante del filtro según el RTT medido (0 hasta 90 ms, hasta 120 ms desde 200 ms; cambios ≤ 40 ms/s).
- **Guarda de clasificatorias:** `effectiveSmooth()` fuerza A en partidas `ranked` aunque la URL pida otra estrategia (prueba unitaria; el panel `?netdebug=1` lo indica).
- **`tools/latencia/latencia.html` v2:** WebSocket real al servidor del juego (ping/pong del protocolo) además de HTTP, y detección de dibujado por software.
- 3 pruebas unitarias (310) y 3 comprobaciones de navegador nuevas (`suavizado.py` 19). Sin cambios de servidor, protocolo, simulación, validaciones, límites ni claves. Versión mostrada v0.8.8.

## v0.8.7 — Filtro visual experimental del rival (A/B/C), banco corregido y combate real — ver `docs/FLUIDEZ_V08_7.md`
- **Filtro de 2.º orden solo visual del rival (online), apagado por defecto:** `?suav=a|b|c` → A actual · B 120 ms · C 200 ms (`src/net/viewfilter.ts`, `PeerViewFilter`). Separado de `Match` y del `Predictor`; no toca controles, servidor, alcances, daño ni colisiones. Sombra, anillo, nombre, objetivo, polvo y efectos sobre el rival salen donde se lo ve; no atraviesa columnas ni paredes; se reinicia con teletransportes, reconexiones, muerte y fin de partida; en cargas/rodadas/saltos usa una constante corta (sin tirón). Offline: sin cambios.
- **Banco corregido:** `Bot.detach()`; el `Predictor` procesaba cada estado dos veces en `tests/netaudit.ts` (Bot + OnlineRunner). Verificado 1 vez por estado; resultados equivalentes (≤ 1,1 pt). `Predictor.onSnapshot` NO descarta `k` igual a propósito (la pausa repite el tick).
- **Nuevo `tests/netcombat.ts`** (clases, arenas, columnas, habilidades de desplazamiento, reconexión, cuadros irregulares; precisión de golpes visibles vs servidor) y `tests/browser/suavizado.py`; 10 pruebas unitarias (`tests/viewfilter.test.ts`).
- **Medidor de latencia a São Paulo:** `tools/latencia/latencia.html` (se publica como `beta/latencia.html`) y `docs/MEDIR_LATENCIA_SAO_PAULO.md`.
- Sin cambios de servidor, protocolo, validaciones, límites ni claves. Versión mostrada v0.8.7.

## Auditoría del multijugador (2026-12-18) — sin cambios en el juego (sigue v0.8.6)
- Nuevo banco `tests/netaudit.ts` (servidor y clientes reales con latencia/jitter simulados por jugador, estrategias de dibujo del rival, FPS regulares/irregulares) y datos en `docs/auditoria_datos/`.
- Nuevo `AUDITORIA_MULTIJUGADOR.md`: diagnóstico (latencia geográfica + extrapolación del rival; infraestructura y FPS descartados como causa de la frecuencia de saltos), proveedores en São Paulo, evaluación de arquitectura y pruebas pendientes.
- `online.config.example.json`: plantilla de la configuración pública para paquetes de auditoría.

## v0.8.6 — Datos reales de la beta v0.8.5: el contador del panel mentía y el stick táctil tiembla — ver `docs/FLUIDEZ_V08_6.md`
- **«5–7 estados/s» era un error del panel `?netdebug=1`:** las tasas se dividían por el tiempo desde que se abrió la conexión (la espera en la sala privada incluida). Ahora las métricas se reinician con cada partida y cuentan desde el primer estado (en el banco: 20 estados/s con RTT 350 ms). El log del servidor muestra `estados enviados X/s por jugador` y `omitidos por cola`; prueba nueva de que con red sana no se descartan estados.
- **Panel:** «mayor paso» (continuo) separado de **«saltos secos»** (N, máx, míos) y «último salto seco» con causa probable (habilidad de desplazamiento o corrección grande).
- **Stick táctil:** histéresis en la cuantización a 8 direcciones (se mantiene hasta bajar de 0,28; activación en 0,4 como siempre) y predicción del rival con la dirección promedio cuando cambia de rumbo ≥ 4 veces en 30 pasos. Mejora pequeña y dentro del ruido (error medio −8 %).
- **Tope de corrección visible 12 → 8 px por paso:** velocidad visible p99 del rival 990 → 750 px/s (−24 %) a cambio de ≈ +3–4 px de error medio (compromiso medido en el banco con RTT 350 ms y jitter 80 ms).
- Sin cambios de protocolo (8 direcciones), de validaciones, límites ni claves. Requiere redesplegar Render solo para el nuevo log; el resto es del cliente (beta/).

## v0.8.5 — Fluidez online, segunda vuelta (medida) — ver `docs/FLUIDEZ_V08_5.md`
- **Relé de la entrada del rival (`pin`, `hello.caps` bit 1):** el servidor reenvía al instante la entrada más nueva del rival cuando cambia de verdad; el predictor la aplica («la más nueva gana» frente al estado). Error de posición del rival (media/p95): 8,4/60 → 6,4/48,7 px (220 ms ±25), 11,1/68 → 9,2/56 (±60), 10,3/71 → 7,8/51 (cortes de 400 ms).
- **Ventana de corrección adaptativa** según jitter vivo (25–70 ms) y tope de 12 px por paso; el jugador local ya se movía en el mismo paso y con las mismas 8 direcciones (ahora con prueba).
- **Servidor:** bucle con calendario absoluto y reloj monótono (sin acumular atraso tras un pico; re-sincroniza si pasan > 250 ms), un solo envío de estado por pasada tras simular, partidas escalonadas, `resincronizaciones` en el log `reloj`. 30 Hz probado: mejora marginal y solo en un escenario (+50 % de ancho de banda) → por defecto sigue 20 Hz (`SNAPSHOT_EVERY=2` opcional).
- **Cliente táctil:** el anillo de equipo pasa a textura y las partes fijas del HUD se dibujan una sola vez (mismo aspecto, verificado con capturas): −26 % de memoria asignada por cuadro y −28 % de comandos de Graphics (proxy Chromium con CPU ×4/×6; no es un iPhone).
- **`?netdebug=1`:** panel de diagnóstico (FPS, tiempo de cuadro p95, RTT, jitter, edad del estado, correcciones/s…).
- Sin cambios en validaciones, límites ni claves. Sin cambios de peso: la división del HTML se evaluó y **no** se aplicó (ver el informe). Requiere redesplegar Render para el relé y el bucle nuevo; los clientes y servidores anteriores siguen siendo compatibles.

## v0.8.4 — Fluidez del modo online (medida) — ver `docs/FLUIDEZ_V08_4.md`
- **Medición:** `src/net/metrics.ts` (estados/s, intervalo, bytes, edad al dibujar, error de predicción propio/rival, correcciones, FPS/cuadro), `tests/netperf.ts` + proxy de latencia `tests/helpers/latproxy.ts`, `tests/browser/netperf.py`, `?netdebug=1` (línea de diagnóstico en pantalla) y `__netReport()` con `?debug=1`.
- **Suavizado continuo de correcciones:** el error visible del rival se absorbe en cada paso (tau 50 ms, tope 10 px/paso) en vez de una fracción por estado recibido. Saltos visibles por paso: p99 ≈ 50–60 px → 10 px (máx 125–234 → 10, salvo cortes de red > 400 ms). Costo medido: el rival se dibuja más rezagado tras un cambio de dirección (error medio 5,4 → 8,4 px; p95 37 → 60 px).
- **Estado compacto negociado** (`hello.caps`, `src/net/snapshot.ts`): solo viaja lo que cambió respecto del luchador recién creado; 1570 → ≈ 605 B por estado. Los clientes viejos reciben el completo. **Estados cada 3 pasos (20/s)** en vez de 4 (`SNAPSHOT_EVERY`): bajada 23,6 → 12,1 KB/s por jugador y edad del estado −15…35 %.
- **Servidor:** deriva del reloj (`/metrics.clock` y línea `reloj …` cada 30 s con partidas), `setNoDelay`/`setKeepAlive` explícitos.
- Sin cambios en validaciones, límites ni claves. Requiere redesplegar Render y republicar `beta/` para el efecto completo.

## v0.8.3 — El bucle 1008 real: el joystick táctil enviaba movimiento fraccionario (`bad_message`)
Con el log nuevo de v0.8.2 se vio que el 1008 era `bad_message`, no `rate_limited`.
- **Causa (reproducida con prueba):** el stick analógico del celular da `mx`/`my` fraccionarios (p. ej. 0,71 / −0,38) y `packInput` los enviaba tal cual; el protocolo exige enteros −1/0/1, así que **cada mensaje de entrada con el stick movido era inválido**. A ~30 mensajes/s son 8 strikes en ~0,25 s → cierre 1008 → reconexión → otra vez. Las entradas se descartaban, por eso el rival veía al iPhone quieto. (Con teclado, siempre enteros: no pasaba en la PC.) Un `ax`/`ay` NaN se serializaba como `null` y también era inválido.
- **Cliente:** `packInput` cuantiza el movimiento a 8 direcciones (umbral 0,4; `quant`) y sanea `ax`/`ay`; la predicción usa la misma trama, así que coincide con el servidor. `NetClient.send` no envía nada hasta recibir `welcome` (nada se envía antes de que el servidor sepa quién es).
- **Servidor:** un `hello` repetido en una conexión ya autenticada se responde con `welcome` sin strike. El **validador no se aflojó** (sigue rechazando fracciones) ni cambiaron límites ni strikes.
- **Log:** `violación … motivo: t=in largo 123: trama 0 campo mx inválido (valor 0.71)` (`whyBad`: tipo, largo y primer campo inválido; nunca el contenido).
- Pruebas (fallan sin el arreglo): cuantización, `whyBad`, `hello` repetido y «iPhone»: stick analógico + corte de 6 s + reanudación con dos `OnlineRunner` (el rival ve moverse al jugador).

## v0.8.2 — Bucle de cierres 1008 tras un corte de red (segunda prueba real, iPhone + Chrome)
Síntoma en Render: `conexión cerrada … código 1008 tras 1 s` cada ~2 s, y el personaje del iPhone quieto en la PC del rival.
- **Causa (reproducida con prueba):** tras un corte (o al reanudar) el cliente acumulaba hasta 600 tramas de entrada y las enviaba a ~360 tramas/s; el servidor admite 80/s sostenidas, las rechaza (`rate_limited`) y a los 8 rechazos cierra con 1008 «abuse». El cliente reconectaba, reenviaba el mismo historial y volvía a ser expulsado. Las tramas rechazadas se descartaban, por eso el rival lo veía quieto. Un cuelgue de red de ≥3 s en el móvil (el navegador entrega de golpe lo retenido) producía el mismo cierre.
- **Cliente:** `Predictor.takeOutbox` conserva sólo las **24 tramas más recientes** (lo que el servidor puede encolar) y funde en la primera conservada las pulsaciones/banderas de las descartadas (no se pierde un golpe o habilidad); `resendFrom` reenvía como mucho 24; tope del buzón de envíos fallidos 600 → 96.
- **Servidor:** con la cola de entradas llena se descarta lo **más viejo** (antes lo más nuevo, que dejaba al jugador clavado en el pasado). La **capacidad de ráfaga** de los cubos de límite sube (mensajes 180→450, tramas 160→640 ≈ 8 s); las **tasas sostenidas no cambian** (90 msg/s, 80 tramas/s) ni los 8 strikes ni el resto de límites.
- **Diagnóstico:** el log de Render registra cada violación (código, strike n/8, cupo restante de mensajes/tramas, segundos conectado) y la causa real de todo cierre 1008 (`abuse`, `ip`, `version`).
- Pruebas: 3 nuevas en `tests/robustez.test.ts` (recorte de buzón, ráfaga de 480 tramas, 15 s sin red + reanudación con `OnlineRunner`); fallan con el código anterior (cierre 1008) y pasan con el nuevo.
- **Requiere redesplegar Render** (servidor) **y republicar `beta/`** (cliente) para el efecto completo; sólo el servidor ya evita la expulsión.

## v0.8.1 — Robustez de la conexión online (tras la primera prueba real con un iPhone)
- **Aviso «Tu rival se desconectó» pegado:** el cliente ignoraba de quién era el aviso (el «volví» propio borraba el del rival) y lo que el servidor difunde mientras uno está desconectado se perdía. Ahora el cliente sólo atiende el estado del **rival**, al reanudar la sesión el servidor reenvía el estado real del rival (con el tiempo de gracia restante) y un aviso más viejo que la gracia se descarta.
- **Latidos más tolerantes:** cualquier mensaje (entradas, ping de la aplicación) cuenta como prueba de vida, no sólo el `pong`; y se corta recién tras **3 latidos seguidos sin ningún tráfico** (15–20 s; antes 1 pong perdido). Se registra en el log de Render cada corte (código, duración).
- **Safari iOS / segundo plano:** el cliente detecta una conexión «abierta pero muda» (4 s al volver a primer plano o recuperar red; 12 s en uso) y reanuda la **misma** sesión en seguida, sin esperar al cierre tardío del sistema.
- Servidor: cada difusión se serializa una vez (sin cambio medible de CPU). `perMessageDeflate` ya estaba desactivado desde v0.8.
- Pruebas: `tests/robustez.test.ts` (6) y medición con CPU limitada (`THROTTLE_PCT` en `tests/load.ts`, `docs/LOAD_TEST_v0.8.txt`).

## v0.8 — 2026-12-16 · Multijugador online y competición real
- **JUGAR ONLINE** en el menú (JUGAR OFFLINE intacto, con el foco inicial de teclado en JUGAR): salas privadas con código de 6 caracteres y enlace `?room=CÓDIGO`, cola casual, clasificatoria online (sólo con cuenta) y revancha. Nunca se reemplaza a un humano por un bot; sólo se muestran los modos que el servidor ofrece de verdad.
- **Servidor autoritativo** (`server/`, Node + `ws`) que ejecuta la misma simulación `src/sim` a 60 Hz; el cliente predice y se reconcilia (`src/net/predict.ts`). Reconexión con gracia de 25 s, sesión reanudable al recargar la pestaña, apagado ordenado, límites y antiabuso (conexiones, IP, mensajes, intentos de código).
- **Cuentas con Supabase Auth** (correo + contraseña; offline no las exige): perfil online, regalo de bienvenida, tienda y equipamiento online **separados** de la economía local de v0.7 (lo local no se importa), ranking Elo (mundial, país, amigos, personaje), historial y amigos (buscar, solicitar, aceptar, rechazar, quitar, invitar a sala, presencia con privacidad).
- **Base de datos**: 3 migraciones SQL versionadas (`supabase/migrations/`), RLS en todas las tablas, escrituras sólo por funciones `security definer` accesibles sólo al servidor; recompensas y precios decididos por el servidor, idempotentes y con topes.
- **Despliegue**: `render.yaml`, `.env.example` (valores falsos), `/health`, validación de variables, guía para no programadores `docs/DESPLIEGUE_RENDER_SUPABASE.md`. Mensaje «Preparando el servidor online…» con cancelar (arranque en frío del plan gratuito), sin pings artificiales.
- **6 idiomas** para toda la interfaz nueva (cientos de claves nuevas; códigos de error estables traducidos en el cliente).
- **Correcciones**: carrera de texturas del retrato en partidas espejo; los diálogos HTML ya no dejan pasar clics al lienzo.
- Pruebas nuevas: unitarias de instantáneas, protocolo/salas, autenticación y seguridad; `tests/db/` (políticas RLS en PostgreSQL local, e2e de cuentas con un doble del protocolo de Supabase); navegador `online.py` (dos clientes), `accounts.py`, `webkit_online.py`; carga y latencia `tests/load.ts` (`docs/LOAD_TEST_v0.8.txt`). Ver `docs/TEST_RESULTS_v0.8.txt`.
- **No se probó contra Render ni Supabase reales ni en celulares físicos** (ver `docs/ONLINE_V08.md`).

## v0.7 — 2026-12-16 · Economía, tienda, equipamiento y personalización
- **Monedas y Gemas de Arena** integradas con la progresión de v0.6 (sin un segundo sistema): monedas por partidas, desafíos, logros, niveles, rangos y maestría; gemas sólo por hitos. Regalo inicial de 500 monedas (también, una vez, para quien viene de v0.6, con lo ya ganado). Sin monedas en entrenamiento, abandono ni partidas inválidas; recompensas idempotentes. Sin pagos reales ni cajas de botín. `docs/ECONOMIA_V07.md`.
- **Tienda de la Arena** (menú → TIENDA): 9 categorías, tarjetas con la imagen real del luchador vestido, rareza (color + rombos + borde), precio, estado (en posesión / equipado / bloqueado / nuevo), vista previa animada de 8 direcciones antes de comprar, confirmación, animación de adquisición, oferta de equipar, aviso de cuánto falta y cómo conseguirlo. 92 objetos definidos por datos.
- **Guardarropa / Inventario** (menú → GUARDARROPA): lo que tienes por clase y categoría, filtro «tengo / equipado», equipar, quitar y restaurar el aspecto original; vista animada (reposo, correr, ataque, victoria) girable.
- **Apariencias reales por clase** (cuerpo recoloreado + capas distintas), **armas cosméticas** (hacha, espada de dos manos, varita, ballesta, dagas…) y **equipamiento** (capas, mano secundaria, carcaj), todo visible en combate, en la selección, el HUD y los resultados. **No cambia ninguna cifra del combate** (verificado). Nueva arquitectura de sprites: cuerpo + capas (`docs/AUDITORIA_KAYKIT_V07.md`, `docs/SPRITE_PIPELINE.md`).
- **Identidad:** 4 avatares, 4 marcos, 5 títulos, 3 anillos de equipo y 3 celebraciones de victoria (confeti, fuegos artificiales, lluvia de oro) nuevos, integrados con los cosméticos de v0.6. Los títulos de prestigio competitivo no se compran. Objetos de maestría que sólo se ganan jugando.
- **Rival de la IA** con apariencia compatible con su clase (50 %, sin relación con la dificultad). El jugador azul y el rival rojo se siguen distinguiendo con cualquier apariencia (anillo, marcador ▼/◆, barra, retrato).
- Resultados con monedas/gemas ganadas y objetos nuevos; HUD y resultados con el retrato del equipamiento real. Copia de seguridad incluye la tienda; «borrar todo» la reinicia (avisa). 6 idiomas (≈120 claves nuevas por idioma). Arreglo: `scrollArea` ahora se desplaza también al empezar sobre un botón o tarjeta.
- **Costo:** HTML de producción 26.188.519 → 34.633.647 B (+32 %), memoria de JS +26 MB; ver `docs/V06_VS_V07.md`.
- Pruebas nuevas: `tests/shop.test.ts` (20), `tests/browser/shop.py` (46), `tests/browser/webkit_shop.py` (9, WebKit emulando iPhone, **no** un iPhone real).

## v0.6 — 2026-12-15 · Progresión, competitividad e internacionalización
- **Perfil local** con nombre editable, avatar, marco, título, nivel/XP, rango, puntos, mejor rango, estadísticas, racha, personaje favorito, tiempo de juego y logros. Migración segura desde los perfiles v1 (v0.3) y v2 (v0.5) sin borrar nada; datos dañados se recuperan (copia `.bak`) o se reemplazan por valores seguros. Copia de seguridad exportable/importable (validada, con suma de verificación) y borrado con confirmación. `docs/PROGRESION_V06.md`.
- **Clasificación local:** 7 rangos (Bronce → Leyenda) con divisiones III/II/I, 7 insignias distintas, barra de progreso permanente en el menú, puntos +25/−15 (más alto el rango, más cuesta perder; empate 0; abandono = una derrota; nunca negativos), IA elegida según el rango y sin «cultivo» de IA fácil, ascensos/descensos, historial (100) con filtros por personaje y modo, rendimiento por personaje y récords. Etiquetada como **local contra IA**: sin jugadores falsos ni posiciones mundiales.
- **Modos:** Partida rápida (XP, sin puntos), Clasificatoria (puntos), Entrenamiento (sin recompensas).
- **XP y niveles** (100, curva configurable), **maestría** por clase, **desafíos** diarios/semanales (banco de 19), **38 logros** y **48 cosméticos** (sin ventajas de combate ni dinero real). Resultados con XP, maestría, puntos, banner de ascenso, recompensas y animaciones saltables.
- **Jugador azul / rival rojo**, incluso en espejo: recoloración selectiva por clase (shader WebGL) + anillos y marcas con forma y texto (▼ TÚ / ◆ IA) + subrayado en la barra de vida; identificadores de equipo para un futuro 2 vs 2. Verificado en los 6 espejos y 4 cruces con píxeles reales.
- **6 idiomas** (Español, English, Português-BR, Français, Italiano, Deutsch): detección automática, selector en Ajustes con cambio instantáneo, persistencia, respaldo en inglés, 726 claves por idioma, pruebas automáticas de claves faltantes/inconsistentes. `docs/INTERNACIONALIZACION.md`.
- **UI renovada:** menú con perfil, rango, XP y desafíos del día; Personajes (explorador), selección con indicadores comparables (daño, defensa, movilidad, control, alcance), dificultad de uso, fortalezas/debilidades, maestría y habilidades tocables; Perfil, Clasificación, Desafíos, Logros, Tutorial (4 páginas, saltable y repetible).
- **Ajustes por categorías** (General, Audio, Gráficos, Controles, Accesibilidad, Datos) con efecto real: calidad baja/media/alta, partículas, sombras, sacudida, destellos, pausa de impacto, números de daño, reasignación de teclas, tamaño/opacidad/distribución táctil, sensibilidad y zona muerta del joystick, indicadores de equipo grandes, efectos reducidos, tamaño de texto. Las pestañas se manejan también con el teclado.
- **Sin cambios de combate:** daño, vida, velocidad y recargas de las 6 clases, las 3 arenas, la IA, las animaciones y el audio no cambiaron. En `src/sim/match.ts` sólo se agregaron contadores de estadísticas (esquivas, interrupciones de definitivas) que no afectan al combate.
- Pruebas: unitarias 184 → 221 (`profile`, `meta`, `i18n`); navegador: keyboard 31, extremes 24, skin 11, ranked 23, touch 61, **teams 46** (nuevo), **meta 36** (nuevo), audio 20, sprites 52, roster 46, webkit 7. Capturas en `docs/screenshots_v0.6/`. Resultados completos en `docs/TEST_RESULTS_v0.6.txt`; comparación con v0.5.2 en `docs/V05_VS_V06.md` (HTML +0,9 %).

## v0.5.2 — 2026-12-15 · Renovación sonora
- **Música real** con fundidos: *Fantasy Medieval Epic Music* (menú, selección, ajustes, estadísticas) y *Medieval Adventure Cinematic Epic Trailer* (combate). Streaming por `<audio>` enrutado por Web Audio (volumen de música independiente también en iOS). Sin música antes del primer toque; la pista de combate se activa en silencio en ese toque (requisito de iOS).
- **Efectos reales** (Kenney Impact Sounds + RPG Audio, CC0, y *Armor Impact From Sword*) superpuestos a la síntesis: impactos contra armadura, pasos según la arena, esquivas/saltos, filos, trampas. Variantes, tono y volumen aleatorios (`src/game/audioPlan.ts`).
- Pasos sincronizados con los apoyos de la animación de carrera; *ducking* de la música en golpes fuertes; ecualizador suave en la música.
- Reanudación del audio tras `interrupted`/segundo plano; decodificación en tandas.
- Licencias: Kenney versionado; los tres archivos de Pixabay **no** se versionan (`assets-src/audio-private/` ignorado) y viajan sólo dentro del HTML. `docs/AUDIO.md`, `ASSET_LICENSES.md`, `licenses/`.
- Pruebas: unitarias 173 → 184 (`audioPlan.test.ts`), navegador `audio.py` (20). HTML ≈ 25,4 MB.
- Sin personajes, funciones ni rediseños nuevos. Sin escuchar: ver `docs/AUDIO.md`.

## v0.5.1 — 2026-12-15 · Jugable desde iPhone (GitHub Pages)
- Compatibilidad con Safari de iOS: metas de app web, `100dvh`, `touch-action:none`, mensaje de error visible en el arranque, desbloqueo de audio con el primer toque. Sin cambios de personajes, estética ni jugabilidad.
- `scripts/deploy-pages.sh` + `docs/DESPLIEGUE_GITHUB_PAGES.md` (rama `claude/arena-legends-pages`); `tests/browser/webkit_ios.py` (WebKit, 7).

## v0.5 — 2026-12-14 · Expansión: seis luchadores, tres arenas, música y base Android
### Contenido
- **Cuatro luchadores jugables nuevos**: Asesino, Arquero, Bárbaro y Pícaro (modelos KayKit CC0 horneados con el pipeline v0.4: 8 direcciones, atlas WebP, retrato). Guerrero y Mago **no** se regeneraron.
- Cada uno con ataque básico, 4 habilidades, definitiva y esquiva propias (Asesino: Corte doble / Puñalada letal / Paso sombrío / Golpe incapacitante / Evasión / Danza de las sombras; Arquero: Disparo / Flecha perforante / Salto evasivo / Flecha inmovilizadora / Cortina de humo / Lluvia de flechas; Bárbaro: Hachazo / Golpe devastador / Salto de guerra / Rugido / Resistencia salvaje / Frenesí; Pícaro: Corte envenenado / Daga tóxica / Retirada astuta / Trampa debilitante / Bomba de humo / Emboscada mortal), íconos procedurales, sonidos distintos, descripción, fortalezas/debilidades y consejos (también visibles en pausa).
- **Simulación** (`src/sim/`): habilidades dirigidas por datos (`AbilityDef`), tipos nuevos (salto, retirada, trampa, humo, emboscada, golpes múltiples, bonificación, lluvia), estados veneno/debilitar/prisa/furia/canalización, trampas y zonas persistentes. Sigue siendo pura y determinista.
- **IA** por arquetipo para las seis clases, con las tres dificultades y sin ventajas ocultas.
- **Tres arenas** elegibles en la selección: Coliseo Antiguo (arte de v0.4, sin rediseñar), **Ruinas del Reino** y **Santuario de Hielo** (arte y distribución de obstáculos propios).
- **Música sintetizada** por arena (acordes y tempo distintos) y ~40 efectos nuevos; volúmenes independientes (ya existían).
### Interfaz y efectos
- Menú con logotipo y plantel rotativo; selección de seis luchadores con retratos, fortalezas/debilidades/consejo y fila de arena; estadísticas por luchador (seis); HUD con íconos de estado (veneno ×n, debilitado, frenesí/prisa) y barra de furia del Bárbaro.
- Efectos sincronizados con eventos reales de la simulación: estelas por clase, auras de estado, zonas de lluvia, trampas, humo, marca de emboscada, números de daño por veneno.
### Rendimiento / arquitectura
- Carga **a demanda** de atlas (`ensurePacks`): residentes Guerrero y Mago, máx. 2 extra en memoria (LRU), retratos siempre. HTML ≈17,7 MB.
- `src/game/dirs.ts` separa utilidades de dirección (probables sin Phaser).
### Android
- Proyecto Capacitor 7 generado (`android/`, `scripts/android-prepare.cjs`, `capacitor.config.json`), orientación horizontal, pantalla inmersiva. **No se compiló APK** (SDK no descargable en el entorno). `docs/ANDROID_CAPACITOR.md`.
### Pruebas y documentación
- Unitarias 129 → **173** (clases nuevas 35, plantel 9). Navegador: nueva `tests/browser/roster.py` (46). Resultados en `docs/TEST_RESULTS_v0.5.txt`.
- Equilibrio: `tests/matrix.ts` (36 combinaciones, dificultad/arena); informes `docs/BALANCE_RESULTS_v0.5_*`.
- Docs nuevas: `docs/V04_VS_V05.md`, `docs/ARQUITECTURA_BASE_REUTILIZABLE.md`. Capturas reales: `docs/screenshots_v0.5/`, `docs/comparacion_v04_v05/`.
- Licencias: modelos KayKit adicionales (CC0) y Capacitor (MIT) registrados en `ASSET_LICENSES.md`.
### Lo que NO se hizo
Rediseño del Coliseo, APK compilado, FPS/audio/táctil reales, balance con humanos, música compuesta por una persona (la actual es sintetizada).

## v0.4 — 2026-12-14 · Transformación artística, jugabilidad y calidad comercial
### Arte (etapas A–D)
- **Personajes 3D convertidos a sprites 2D de 8 direcciones**: Caballero (espada + escudo) y Mago (bastón + libro de hechizos) de KayKit (CC0). El juego sigue siendo Phaser 3 + TypeScript en 2D; three.js sólo se usa en herramientas de generación.
- **Pipeline reutilizable** (`tools/sprites/`): modelo → animación → 8 direcciones → cuadros transparentes recortados → atlas WebP → manifiesto → Phaser. Guerrero 768 cuadros, Mago 720. Alternativa Blender incluida **sin probar**. Documentado en `docs/SPRITE_PIPELINE.md`.
- `AtlasSkin` (nueva máscara por defecto): animación sincronizada con la simulación (cuadro de impacto = instante del golpe), prioridades, histéresis de dirección, sin correr de espaldas, anclaje estable de pies, estela de espada y destello del bastón en la punta real, auras de estados.
- Retratos de HUD/selección: busto real del modelo. Menú: vista previa con los modelos nuevos.
- Arena: suelo de arena clara con reborde de piedra (contraste con el Caballero).
- Arquitectura de clases futuras preparada (Asesino, Asesino encapsulado, Bárbaro, Arquero) — **sin agregar ninguna jugable**.
### Jugabilidad / IA / equilibrio (etapa E)
- Se investigó primero por qué el Guerrero perdía: perseguía una posición vieja del Mago y chocaba con columnas. Nuevo `src/sim/nav.ts` (campo de distancias por rejilla alrededor de las columnas) + persecución con intercepción; perfiles de IA con `track`, `chase`, `comboChance`. Sin trampas (sólo usa lo que ve).
- Resultados reproducibles antes/después en `docs/BALANCE_RESULTS_v0.4.txt`.
- Tolerancia de 70 ms al soltar diagonales con el teclado (`src/game/inputGrace.ts`): la orientación ya no queda en un lado cardinal.
### Móvil (etapa F)
- Joystick: el centro es el punto exacto del toque (sin corrimiento hacia adentro en el borde); tocar sin mover no mueve al personaje. Cancelaciones del sistema (`touchcancel`/`pointercancel`/cambio de orientación) sueltan los controles.
- Modo de diagnóstico táctil (apagado por defecto) en Configuración.
- Preparación Capacitor/Google Play documentada (no se compiló ni publicó nada): `docs/ANDROID_CAPACITOR.md`.
### Pruebas y documentación (etapa G)
- Unitarias: 129 (122 anteriores + inputGrace 4 + navegación 3). Navegador: keyboard 30, extremes 24, skin 11, ranked 23, touch 45, sprites 52.
- Licencias: KayKit y Benchmoth conservadas en `licenses/`; `ASSET_LICENSES.md` y `THIRD_PARTY_LICENSES.txt` actualizados.
### Lo que NO se hizo (ver KNOWN_ISSUES.md)
Rediseño completo de menús/estadísticas/ajustes, coliseo reconstruido, música nueva, FPS reales en dispositivo, prueba táctil en celular real, clase nueva jugable.

## v0.3 — 2026-12-14
(Sin cambios respecto de la versión anterior de este archivo: arte procedural detrás de `CharacterSkin`, equilibrio, clasificatoria, táctil. Ver el historial git: etiqueta `v0.3`.)
