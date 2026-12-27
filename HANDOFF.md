# HANDOFF — ARENA LEGENDS

Documento de traspaso: permite retomar desde una conversación nueva sin contexto previo. Complementa `CLAUDE.md` (reglas permanentes). **Actualizalo al final de cada sesión.**

Última actualización: 2026-12-25 · Versión del juego: **v0.10.0-beta** (rediseño audiovisual; rama `claude/arena-legends-v0.8-online`, commits SIN subir hasta el cierre de la tarea y **sin fusionar**) · la raíz de Pages sigue en v0.9.0 (no se toca sin autorización expresa).

## 🎼 Piloto de música, animación y sonido de combate (2026-12-27) — lo MÁS reciente (NO publicado)
Detalle: **`docs/PILOTO_MUSICA_COMBATE.md`**. Commit de partida `5845491`. Compilación aislada `node scripts/build.cjs --pilot` → `dist-piloto/index.html` (selector Original/Piloto; Guerrero vs Arquero, Coliseo). Pista candidata de Mauro (procedencia sin confirmar; fuente en `assets-src/audio-private/pilot/`, ignorada por git; regenerar la copia con `tools/audio/preparar_pista_piloto.py`). 3 variantes de ataque básico por luchador (gesto + sonido) y 3 reacciones de voz; todo es presentación sobre eventos existentes.
- **Pendiente de una persona:** escuchar/jugar (altavoz del celular y auriculares) y decidir. **Hasta ese veredicto NO se extiende a Bárbaro, Pícaro, Mago ni Asesino**, y la publicación (raíz o beta pública) se decide por separado. Si se descarta: se quita `--pilot` sin tocar nada más.

## ✨ Pulido del combate v0.10.1 (2026-12-27)
Detalle: **`docs/MATRIZ_V0101.md`** (requisitos, estado y límites), `docs/HALLAZGOS_V0101.md`, `docs/AUDIO_V0101.md`, `docs/perf/COMPARACION_V0101.md`, `docs/GUIA_REVISION_V0101.md` (qué mirar y escuchar), `docs/INVENTARIO_ARTE_V0101.md`, `docs/ARQUITECTURA_FUTURA_V011.md` (sólo documento).
- Hecho: ambiente sonoro por arena, texto de lanzamiento junto a la barra, pruebas/herramientas nuevas, versión visible v0.10.1. Arenas/VFX/personajes: revisados, sin cambios.
- **Publicada SOLO en `beta/` (autorizado por Mauro, 2026-12-27):** `v0.10.1-beta+725fbc8`, rama pages `2070ecb`; raíz sin cambios (v0.9.0, sha `ea1128868b45`), `pwa_live` 8/8. Reversa de la beta: volver `beta/` al commit `19b83c2` de la rama pages.
- **Pendiente de una persona:** escuchar el ambiente (muestras con `tools/audio/capturar_ambiente.py`), probar en teléfono real/GPU, (la raíz de Pages sigue v0.9.0 y no se toca sin autorización expresa).
- Abierto (no se corrigió a propósito, fuera de alcance): ventanas casi quietas de la IA fuera de columnas (`HALLAZGOS_V0101.md` H-01) — requiere permiso para tocar la simulación.
- Respaldo: commits empujados a `claude/arena-legends-v0.8-online`; la etiqueta local `respaldo-antes-personajes-v010` NO es respaldo remoto.

## 🧑‍🎤 Personajes y muñeco (paquetes 08 y 09, 2026-12-27) — lo MÁS reciente
Detalle y veredicto honesto en **`docs/PERSONAJES_V010.md`**. Atlas de 5 luchadores rehorneados con materiales PBR (`ARENA_AL8=1`, `assets-src/kaykit-al8`), Bárbaro sin cambios, muñeco con arte (`assets/dummy`, `prepare_dummy.py`). Restauración: `git checkout 0f624ec -- assets/sprites`. Paquete 09 = referencias: experimento con `bpy` descartado (`tools/assets/p9_experimento_guerrero.py`). Próximo paso posible: encargar mallas rigueadas (GLB con el rig KayKit) a un artista 3D. **Publicado SOLO en `beta/`.**

## ⚔ Renovación gráfica del combate (2026-12-27) — lo MÁS reciente
Paquetes 06 (arenas) y 07 (VFX + HUD) integrados. Detalle técnico, puntos de extensión para renovar modelos/armas/animaciones y arte no usado: **`docs/COMBATE_V010.md`**. Resumen: error de íconos que crecían corregido (`hud.ts`, `touch.ts`, prueba `hud_icons.py`); arenas por capas (`arenaLayers.ts`, `combatArt.ts`, `arenaPieces.ts`) sobre la física intacta; atlas de VFX en `vfx.ts` (`blast`, `trail`); placa bajo la barra de habilidades. Pipeline `tools/assets/prepare_combat_art.py`. Rendimiento antes/después: `docs/perf/RESUMEN.md`. Capturas comparativas: `docs/screenshots_v0.10c/`.
- Respaldo previo a la tarea: commit `5b48a67` (la etiqueta `respaldo-antes-combate-v010` es sólo local) y beta anterior publicada. **Publicado SOLO en `beta/`**; la raíz sigue en v0.9.0.
- Pendiente: probar en teléfono/GPU reales; decidir si algún día se usan los marcos `hud_*`; capas frontales/azulejos del pack 06 sin uso.

## 🖼 Integración gráfica completa (2026-12-27) — lo MÁS reciente
Integrados los 5 packs de ChatGPT (fondos, íconos de habilidad, insignias, retratos, 6 héroes + 24 apariencias, 57 ítems de tienda) con `tools/assets/prepare_art.py` y `src/game/artpacks.ts`; ver CHANGELOG y KNOWN_ISSUES. Tienda rediseñada con ilustraciones y selector «Ilustración | En combate». Publicado SÓLO en `beta/`; la raíz sigue en v0.9.0. **Pendiente:** que el dueño pruebe en teléfono real; arenas y personajes de combate con arte nuevo (ChatGPT trabaja las arenas aparte); decidir si usar `rank_unranked`. Capturas: `docs/screenshots_v0.10b/`.

## 🎨 Piloto de arte externo: fondo del lobby (2026-12-26) — lo MÁS reciente
- Llegó `ARENA_LEGENDS_PILOTO_LOBBY.zip` (ChatGPT): un solo archivo, `bg_lobby.png` 1720×720. Integrado: WebP q85 (153 KB) en `assets/ui/bg/bg_lobby.webp`, embebido por `scripts/build.cjs` (`__BACKGROUNDS__`), cargado por `src/game/backgrounds.ts` y usado por `menuBackdrop(..., 'hall', 'bg_lobby')` en el lobby. **Respaldo:** si falta el archivo o falla la decodificación se ve el fondo procedural de siempre. Sin estirar: franja central 1280 + bandas de 220 px (se ven en pantallas alargadas).
- Ajuste mínimo en `menu.ts`: pies del héroe a y=582 (antes 556) para apoyarlos en el suelo del arte; el rótulo del luchador bajó a y=624. Nada de controles/estadísticas.
- `tests/backgrounds.test.ts` valida 1720×720, peso ≤300 KB y que no haya PNG fuente en el repo. `tests/browser/pwa.py` ahora permite ≤7 WebP embebidos (6 héroes + 1 fondo).
- Capturas: `docs/screenshots_v0.10/piloto_lobby_16x9.png` y `piloto_lobby_ultrapanoramico.png`. **Publicado SOLO en `beta/`** (autorizado por Mauro, 2026-12-26): `https://pregely46.github.io/arena-legends/beta/` = `v0.10.0-beta+71b3a23` (incluye la corrección `CLS.DUMMY.NAME`). La raíz no cambió (index 435175b70238, sw.js b5de30287548, manifest 3b6b4b59ac84; sigue v0.9.0); el commit de Pages sólo tocó `beta/index.html`, `beta/sw.js` y `beta/README.md`. Render/Supabase sin cambios. `pwa_live.py` 8/8.
- El arte congelado sigue valiendo para todo lo demás hasta recibir las fases del inventario.

## ⏸ Arte congelado: esperando recursos gráficos externos (2026-12-26) — lo MÁS reciente
- Tras probar la beta v0.10.0, el dueño decidió **cambiar de metodología**: ChatGPT genera los recursos gráficos profesionales y Claude Code los integra. **No se toca más el apartado gráfico** (fondos, arenas, HUD, VFX, tienda visual) hasta recibirlos; todo lo hecho hasta ahora se conserva como respaldo/red de seguridad.
- **Inventario para ChatGPT:** `docs/INVENTARIO_RECURSOS_GRAFICOS.md` (medidas exactas, formato, alfa, perspectiva, anclas, nombres, fases, integración y lista de aceptación; ids reales salen del código). Fases: 1 menús (fondos 1720×720, insignias, íconos, retratos, héroes, ítems) · 2 arenas/decorados/UI · 3 atlas de combate (riesgo alto).
- Corregido el texto crudo **`CLS.DUMMY.NAME`**: faltaban `cls.dummy.name/tag/role` (el `className('dummy')` del modo entrenamiento mostraba la clave); agregados en los 6 idiomas + prueba (`tests/i18n.test.ts`, 321 unitarias).
- **Próximo paso al recibir los recursos:** validar medidas por script, integrar por fases (sección 11 del inventario), conservar el arte procedural como respaldo si falta un archivo, correr la batería y pedir autorización antes de volver a publicar `beta/`.

## v0.10.0-beta — Rediseño audiovisual (lo más reciente)
Contrato: `PROMPT_MAESTRO_ARENA_LEGENDS.txt` (paquete `ARENA_LEGENDS_PACK_REDISENO_V010.zip`, fuera del repo). **Estado y matriz de requisitos: `docs/REDISENO_AUDIOVISUAL_V010.md`** (mapa de pantallas incluido); arte: `docs/ART_DIRECTION_V010.md`; audio: `docs/AUDIO_V010.md`; pruebas: `docs/TEST_RESULTS_V010.md`; capturas reales: `docs/screenshots_v0.10/`.
- Hecho: sistema de diseño + fondo de coliseo procedural, lobby nuevo, Luchadores, Misiones, Competición, Configuración/Perfil (marco), Tienda/Colección (marco + accesos), audio de cuenta regresiva/hechizos/UI. Ninguna regla de simulación, servidor, protocolo, SQL ni economía cambió.
- **Falta / no se hizo** (ver matriz): arte nuevo de combate (arenas Ruinas/Santuario, HUD, VFX), pestañas superiores de la tienda del mockup, barra lateral de Configuración, composición nueva de Perfil y Precombate (emblema VS). El audio nuevo **no fue escuchado**; no hubo teléfono real.
- Pruebas de navegador que cambiaron de selector por el lobby (no de criterio): `keyboard.py`, `touch.py`, `shop.py`, `webkit_shop.py`; `pwa.py` (HTML con ≤6 WebP de luchadores; espera el aviso «listo sin conexión»), `sprites.py`/`extremes.py` (reinicios medidos con la partida nueva ya creada y sin la pantalla `results` que abre un KO espontáneo en este entorno lento).
- **Publicado SOLO en `beta/`** (autorizado por el dueño) el 2026-12-25: `https://pregely46.github.io/arena-legends/beta/` = `v0.10.0-beta+9306c0e`. Respaldo de la beta anterior (v0.9, 66dbbfc) en la rama `claude/arena-legends-pages-backup-beta-v09`. Raíz (`v0.9.0+66dbbfc`) y `v0.7/` sin cambios (verificado por hash). `pwa_live.py` sobre la beta: 8/8. Render y Supabase no se tocaron. Reversa de beta: restaurar `beta/` desde la rama de respaldo.

## v0.9.0 publicada en la raíz (2026-12-19) y siguiente paso: v0.10
El dueño autorizó la beta pública en `https://pregely46.github.io/arena-legends/` (raíz = v0.9.0). Respaldo de la v0.7 en `/v0.7/` y rama `claude/arena-legends-pages-backup-v0.7`; `beta/` queda para probar lo siguiente; reversa en `scripts/rollback-pages-root.sh`. Detalle en `docs/PWA_V09.md` («Publicación»). **No se agregaron funciones en esta etapa.** **Próxima versión pedida por el dueño (v0.10, NO iniciada):** temporadas competitivas, recompensas exclusivas, rangos y salón de la fama, con la motivación competitiva de las arenas de World of Warcraft como referencia pero **identidad original** (sin nombres, arte ni marcas de Blizzard). Punto de partida: `src/meta/` (rangos/puntos), el Elo/ranking online de v0.8 (`server/`, `supabase/migrations/`) y la economía online; una temporada necesita datos del lado del servidor (Supabase) para ser creíble — ver `docs/ONLINE_V08.md`. Flujo acordado: desarrollar → publicar en `beta/` → probar en celular → pedir autorización → raíz.

## v0.9.0 — PWA instalable y base Capacitor
Ver `docs/PWA_V09.md` (diseño, uso, límites). `npm run build:pwa` → `dist-pwa/` (index + sprites como archivos + manifiesto + `sw.js` + íconos/splash); `npm run build` sigue dando el HTML único. Publicada en la raíz y en `beta/` (ver arriba). Código: `src/game/pwaCore.ts` (pura, probada) y `src/game/pwa.ts` (DOM), `scripts/pwa/sw.template.js`, `tools/pwa/make_assets.py` (regenera íconos/splash; **sobrescribe** los mipmaps/splash de `android/`), `scripts/android-prepare.cjs` (usa `dist-pwa`). Prueba: `python3 -I tests/browser/pwa.py` (42). Pendiente del dueño: probar la instalación en un Android y un iPhone reales; decidir si la PWA pasa a la raíz; agregar `https://localhost` a `ALLOWED_ORIGINS` si algún día se compila la app nativa; cuenta de Google Play sólo con autorización (pago). Pendiente de la línea anterior: medir latencia desde Argentina y decidir el servidor en São Paulo (`docs/MIGRACION_SAO_PAULO.md`).

## v0.8.8 — Decisión estructural del multijugador
Ver `docs/FLUIDEZ_V08_8.md` (conclusión **B**: la sincronización actual no tiene un defecto que justifique reconstruirla; el factor dominante es el RTT y falta medir un servidor más cercano). Se evaluaron con el banco (`tests/netcombat.ts`, estrategias nuevas `I`/`J` = interpolación de estados autoritativos 100/60 ms y contrafactual de compensación de latencia) y **ninguna mejora suavidad y precisión a la vez**. Implementado, apagado por defecto: `?suav=auto` (estrategia D: filtro 0 con RTT ≤ 90 ms hasta 120 ms con RTT ≥ 200 ms) y **guarda de clasificatorias** (`effectiveSmooth`: en ranked siempre A). `tools/latencia/latencia.html` v2 mide WebSocket real y detecta dibujado por software. **Pendiente del dueño:** abrir `…/beta/latencia.html` en PC y celular, copiar el resultado; si WebSocket a Render ≥ 150 ms y São Paulo ≤ 100 ms (HTTP), probar un VPS en São Paulo (necesita autorización; nada contratado). Siguiente trabajo técnico posible: separar estado simulado y estado de vista del `Predictor` (no justificado por los datos todavía).

## v0.8.7 — Filtro visual experimental del rival
Ver `docs/FLUIDEZ_V08_7.md`. **Apagado por defecto**: `?suav=a|b|c` en la URL de la beta elige A (actual), B (filtro 120 ms) o C (200 ms) del rival, solo online y solo dibujado (`src/net/viewfilter.ts`; el `Match` y el `Predictor` no se tocan). Banco corregido (`Bot.detach()`; las conclusiones de la auditoría no cambian) y banco de combate real `tests/netcombat.ts`. Resultado medido: baja los saltos del rival de 14–29 % a 2–7 % de los cuadros con RTT 250–300, a costa de +7–9 px de distancia a la verdad, igual precisión de golpes cuerpo a cuerpo a RTT 250, **peor** precisión a RTT 100 y peor contacto visual de proyectiles. Pendiente del dueño: prueba humana A/B/C en la beta (§8 del informe), medir el RTT a São Paulo (`docs/MEDIR_LATENCIA_SAO_PAULO.md`, página `beta/latencia.html`) y decidir. No habilitar para clasificatorias sin esa prueba. Siguiente experimento razonable (no hecho): filtro adaptativo al RTT y separar estado simulado / estado de vista en el `Predictor` (§5 del informe).

## Auditoría del multijugador (2026-12-18, sin cambios en el juego)
Ver `AUDITORIA_MULTIJUGADOR.md` (autónomo, para análisis independiente) y `docs/auditoria_datos/` (JSON crudos; banco `tests/netaudit.ts`). Diagnóstico: infraestructura descartada (20,0 estados/s estables, servidor ocioso); causa = latencia geográfica (RTT ≈ 300 ms a Ohio) actuando a través del diseño que dibuja al rival extrapolado ≈ 1 RTT; los FPS no explican la frecuencia de saltos. Propuestas pendientes de autorización del dueño: (1) servidor en São Paulo (medir RTT real antes; no se contrató nada), (2) filtro de presentación del rival (beta). No repetir ajustes de `tau`/`maxStep`/`snapshotEvery`.

## v0.8.6 — Datos reales de la beta v0.8.5 (lo más reciente)
Ver `docs/FLUIDEZ_V08_6.md`: el «5–7 estados/s» del panel era un contador mal calculado (no la red); stick táctil con histéresis; tope de corrección 8 px. Pendiente del dueño: probar la beta v0.8.6 con `?netdebug=1` (ahora muestra «saltos secos» y «último salto seco» con causa) y decidir si se quiere mostrar al rival con menos extrapolación (cambia la sensación de combate; no implementado). Nada fusionado a `main`; la raíz de Pages sigue en v0.7.

## v0.8.5 — Fluidez online, segunda vuelta
Ver `docs/FLUIDEZ_V08_5.md` (tabla antes/después, 30 Hz descartado como valor por defecto, perfil del cliente como proxy, análisis del peso del HTML sin cambios). Pendiente del dueño: redesplegar Render (relé `pin` + bucle nuevo) y probar la beta con `?netdebug=1` en el iPhone (captura del panel). Nada fusionado a `main`; la raíz de Pages sigue en v0.7.

## v0.8.4 — Fluidez online medida
Ver `docs/FLUIDEZ_V08_4.md` (antes/después, límites físicos). Pendiente del dueño: probar la beta con `?netdebug=1` en el iPhone y pasar la línea que aparece sobre el campo; decidir si cambiar la región de Render (servicio nuevo, gratis) para bajar el ping. Nada fusionado a `main`; la raíz de Pages sigue en v0.7.

## v0.8.3 — Causa real del 1008: stick táctil fraccionario
Ver `CHANGELOG.md`. Falta: Render ya autodespliega la rama; **republicar `beta/` sólo con OK expreso del dueño** (el arreglo principal está en el cliente) y probar de nuevo en iPhone real mirando el log (`violación … motivo:`).

## v0.8.2 — Bucle de cierres 1008
Tras la 2.ª prueba real (iPhone + Chrome contra Render) se halló y corrigió el bucle «reconectar → reenviar historial → 1008 abuse» (ver `CHANGELOG.md`). Falta: **redesplegar Render** (Manual Deploy del último commit; `autoDeploy:false`) y, con OK expreso del dueño, **republicar `beta/`**; luego otra prueba real y revisar el log (`violación`, `cierre 1008`). Nada publicado ni fusionado.

## v0.8.1 — Robustez de la conexión
Tras probar la copia /beta/ contra Render real (iPhone + Chrome) se corrigió el aviso de rival desconectado que quedaba pegado, se hicieron los latidos tolerantes y el cliente reanuda al instante una conexión muda (ver `CHANGELOG.md`, `KNOWN_ISSUES.md`). **El servidor de Render debe redesplegarse y /beta/ republicarse para tomar los cambios** (Pages sigue sin tocarse hasta que el dueño lo pida).

## v0.8 — Multijugador online y competición
Duelo 1 vs 1 en tiempo real entre dos celulares/redes distintas con **servidor autoritativo** (Node + `ws`, reutiliza `src/sim`), salas privadas, cola casual, clasificatoria online con Elo, cuentas (Supabase Auth), perfil/tienda/ranking/amigos online, revancha, reconexión (25 s). JUGAR OFFLINE y todo v0.7 siguen intactos.
- Léelo en este orden: `docs/ONLINE_V08.md` (arquitectura, protocolo, seguridad y límites, qué está hecho/parcial/pendiente) → `docs/DESPLIEGUE_RENDER_SUPABASE.md` (pasos exactos para el dueño, sin programar) → `docs/ESTRATEGIA_RAMAS.md` → `docs/TEST_RESULTS_v0.8.txt` → `docs/LOAD_TEST_v0.8.txt`.
- Código: `server/` (`index` HTTP+ws+`/health`, `hub` salas/colas/API, `host` partida, `backend` + `supabase` + `rewards`, `config` variables de entorno), `src/net/` (`protocol`, `client`, `predict`, `auth`, `config`), `src/game/netSession.ts` + `scenes/online.ts|account.ts` + `domDialog.ts`, `src/i18n/ui/online.ts|account.ts`, `supabase/migrations/*.sql`, `render.yaml`, `.env.example`, `online.config.json`.
- **Estado de despliegue (lo que falta, sólo lo puede hacer el dueño):** (1) ejecutar las 3 migraciones SQL en Supabase, (2) configurar Auth (URL del sitio), (3) crear el servicio en Render con los valores de `docs/DESPLIEGUE_RENDER_SUPABASE.md` (la clave `SUPABASE_SECRET_KEY` va **sólo** en Render), (4) pasar la URL `wss://…` de Render y la clave **publicable** → completar `online.config.json`, reconstruir y publicar Pages (`scripts/deploy-pages.sh`). **Pages sigue en v0.7 a propósito** hasta que exista un servidor verificado.
- Pruebas nuevas: unitarias `snapshot`, `online`, `auth`, `security`; `tests/db/run.sh` (políticas SQL), `tests/db/accounts.e2e.ts`; navegador `online.py` (dos clientes), `accounts.py`, `webkit_online.py`; carga `tests/load.ts`. Comandos en `CLAUDE.md`.
- **Verificado sólo en local:** sin Render/Supabase reales ni celulares físicos (ver `KNOWN_ISSUES.md`). **No implementado:** banners, clase favorita elegible, retorno del correo de recuperación, temporadas, lag compensation, 2v2.
- Ideas siguientes: probar con amigos reales tras desplegar, medir con la latencia real de Render, temporadas de ranking, espectador/repetición, 2v2 online.

## v0.7 — Economía, tienda, equipamiento y personalización (lo más reciente)
Monedas de Arena y Gemas, tienda con 9 categorías, guardarropa/inventario con vista previa animada (8 direcciones, probar antes de comprar), 92 ítems de catálogo (30 apariencias, 24 armas, 19 equipamientos, 4 avatares, 4 marcos, 5 títulos, 3 efectos/anillos, 3 celebraciones), apariencias y equipo **visibles en combate** (sprites por capas + recoloreo por shader), apariencias para la IA, recompensas de progresión (nivel, rango, logros, desafíos, maestría) y migración segura desde v0.6 con concesión retroactiva única. **El combate (sim) no cambió y no importa nada de la tienda** (hay una prueba que lo verifica).
- Léelo en este orden: `docs/ECONOMIA_V07.md` (reglas, precios, antifarmeo, límites de seguridad) → `docs/AUDITORIA_KAYKIT_V07.md` → `docs/V06_VS_V07.md` (peso/memoria) → `docs/TEST_RESULTS_v0.7.txt` → `docs/SPRITE_PIPELINE.md` (sección de capas).
- Código nuevo: `src/shop/` (lógica pura, sin Phaser: `types`, `config`, `state`, `economy`, `rewards`, `service` (`LocalShopService`, interfaz lista para un servidor futuro), `looks`, `catalog*`), `src/i18n/shop.ts` + `src/i18n/ui/{shopUi,shopItems}.ts`, `src/game/{lookArt,looksRuntime,celebrate}.ts`, `src/game/scenes/shop.ts` (modos `store`/`inventory`), cambios en `atlasSkin`, `teams`, `spritePacks`, `hud`, `menu`, `results`, `select`, `widgets`.
- Estado guardado: `arenaLegends.shop.v1` (+ `.bak` / `.corrupt`). Compras idempotentes (`ops`), recompensas idempotentes (`claimed`); si falla el guardado, la compra se revierte. **El almacenamiento local es editable: no es una economía segura** (documentado; no hay cuentas, pagos ni servidor).
- Atlas: `assets/sprites/<clase>/` ahora trae cuerpo sin capa/carcaj/armas (`layered:true`) y `layers/<id>/` con cada pieza. Se regeneró con `tools/sprites/bake_char.py` (v0.7); no volver a hornear sin necesidad.
- Pruebas nuevas: `tests/shop.test.ts` (20), `tests/browser/shop.py` (46), `tests/browser/webkit_shop.py` (9, necesita URL HTTP: `(cd dist && python3 -m http.server 8766 &)` y `python3 -I tests/browser/webkit_shop.py http://127.0.0.1:8766/index.html`). Capturas: `docs/screenshots_v0.7/` (`tools/capture/v07.py`); comparación de rendimiento: `tools/capture/perf.py`.
- **No implementado / parcial:** banners de perfil y clase favorita elegible; sin poses nuevas ni cambio de casco; la celebración de cuerpo entero sólo en el guardarropa (resultados usa el busto con equipamiento); HTML +32 % (34,6 MB) y heap +26 MB.
- **Pendiente humano (no verificable aquí):** iPhone/Android reales (WebKit sólo emulado), FPS en celulares modestos, juzgar precios/ritmo de la economía con jugadores, traducciones con nativos, decidir la fusión de las PR.
- PR de v0.7: pregely46/arena-legends#4 (base = rama v0.6, sin fusionar). Pages publicada desde `e1d90ab` (commit `78c900b` de la rama de Pages; sha256 del `index.html` = el de la corrida de pruebas, `2d977ad7…`). Nota: las capturas `guardarropa_*` usan un perfil de prueba con monedas infladas (saldo irreal en pantalla).
- Despliegue: `scripts/deploy-pages.sh` + `git push origin claude/arena-legends-pages`. Restauración v0.6: rama `claude/arena-legends-pages-backup-v0.6`.
- Ideas siguientes: banners y clase favorita, 2v2 (los equipos ya se diferencian), servicio de tienda remoto detrás de `ShopService`, packs temáticos de apariencias.

## v0.6 — Progresión, competitividad e internacionalización 
Perfil local, 7 rangos con divisiones y puntos, modos Rápida/Clasificatoria/Entrenamiento, XP (100 niveles), maestría por clase, desafíos, 38 logros, 48 cosméticos, jugador azul/rival rojo (también en espejo), 6 idiomas, menú/perfil/clasificación/personajes/resultados renovados, ajustes por categorías con efecto real, tutorial, copia de seguridad. **El combate no cambió.**
- Léelo en este orden: `docs/PROGRESION_V06.md` (reglas y números) → `docs/INTERNACIONALIZACION.md` → `docs/V05_VS_V06.md` (costo) → `docs/TEST_RESULTS_v0.6.txt`.
- Código nuevo: `src/meta/` (lógica pura, probada en Node: `ranks`, `xp`, `profile`, `progress`, `challenges`, `achievements`, `cosmetics`, `classInfo`, `backup`, `types`), `src/i18n/` (diccionarios y `t()`), `src/game/teams.ts` (equipos), `src/game/scenes/{characters,profile,ranking,challenges,achievements,tutorial}.ts`, `widgets.ts`/`screen.ts`/`classPanel.ts`. `src/game/settings.ts` expone `recordMatch(MatchSummary): Report`, único punto por el que una partida entra al progreso (idempotente por `id`).
- Pruebas nuevas: `tests/{profile,meta,i18n}.test.ts`; navegador `teams.py`, `meta.py` (y `touch.py`, `keyboard.py`, `extremes.py`, `ranked.py` adaptados a las pantallas nuevas y al idioma `es-AR`). Capturas: `docs/screenshots_v0.6/` (generadas con `tools/capture/v06.py`).
- **Pendiente humano (no verificable aquí):** probar en iPhone/Android reales, medir FPS en celulares modestos, escuchar el audio, revisar las traducciones con hablantes nativos, probar el balance de puntos con personas, decidir la fusión de PRs (#2 y la de v0.6).
- Despliegue: GitHub Pages (`scripts/deploy-pages.sh` + `git push origin claude/arena-legends-pages`, misma URL). Respaldo de la versión anterior: rama `claude/arena-legends-pages-backup-v0.5.2` (las etiquetas git no se pueden subir desde este entorno).

## Dónde estamos (v0.5)
v0.5 agrega seis luchadores jugables (Guerrero, Mago + Asesino, Arquero, Bárbaro, Pícaro), tres arenas (Coliseo, Ruinas del Reino, Santuario de Hielo), música sintetizada por arena, IA por arquetipo, menú/selección/estadísticas renovados, carga a demanda de atlas y un proyecto Android (Capacitor) **sin compilar**. Detalle: `CHANGELOG.md`, `docs/V04_VS_V05.md`.

### Estado de verificación (ver `docs/TEST_RESULTS_v0.5.txt` para el detalle de la corrida final)
- `tsc` limpio · 173 unitarias · navegador: keyboard, extremes, skin, ranked, touch (producción) + sprites y roster (`--dev`).
- Equilibrio IA vs IA: `docs/BALANCE_RESULTS_v0.5_*`; contraataques marcados (Arquero>Mago, Asesino>Arquero, Mago>Pícaro) documentados, **no** corregidos a la fuerza.

## v0.5.1 — iPhone / GitHub Pages
Ver `docs/DESPLIEGUE_GITHUB_PAGES.md`. Rama de despliegue `claude/arena-legends-pages` (sólo `index.html`); activar Pages a mano (Settings → Pages → Deploy from a branch). Regenerar: `scripts/deploy-pages.sh` + push. Prueba WebKit: `tests/browser/webkit_ios.py` (WebKit se instala con `PLAYWRIGHT_BROWSERS_PATH=<dir> python3 -m playwright install webkit` + libs apt; hace falta permitir `cdn.playwright.dev`).

## v0.5.2 — Audio
Ver `docs/AUDIO.md`. Los MP3/WAV de Pixabay viven sólo en `assets-src/audio-private/` (**ignorado por git**; se regenera con `tools/audio/prepare_audio.py` desde los originales) y se incrustan en el HTML; Kenney (CC0) está en `assets/audio/sfx/`. `scripts/deploy-pages.sh` publica el HTML (con audio) en `claude/arena-legends-pages`. Si se pierde `assets-src/audio-private/`, pedir de nuevo los tres MP3 al usuario.

## Cómo arrancar una sesión nueva
```bash
git checkout claude/arena-legends-v0.7-shop
npm ci
pip install playwright pillow          # sólo pruebas de navegador / sprites
npm run check                          # typecheck + 241 pruebas + build
node scripts/build.cjs --dev           # antes de sprites.py y roster.py
npx tsx tests/matrix.ts 40 normal coliseum --write   # matriz 6×6 (≈ minutos)
```
Lectura mínima: `CLAUDE.md` → este archivo → `KNOWN_ISSUES.md` → `docs/ARQUITECTURA_BASE_REUTILIZABLE.md` si vas a tocar estructura.

## Mapa del repositorio
```
src/sim/        simulación pura (config=TODO el balance y las clases, match, ai, nav, runner)  ← sin Phaser
src/meta/       progresión pura (rangos, XP, perfil, desafíos, logros, cosméticos, copia de seguridad) ← sin Phaser
src/i18n/       6 idiomas: t(), diccionarios, textos de simulación traducidos
src/game/       escenas, atlasSkin (SLOT_ANIM/TRAILS por clase), spritePacks+loader (carga a demanda),
                arenaScene (Ruinas/Santuario), icons, vfx, audio (síntesis + temas), hud, táctil, perfil
scripts/        build.cjs (un solo HTML), android-prepare.cjs
android/        proyecto Capacitor 7 (no compilado)     assets/sprites/ atlas de las 6 clases
tools/          pipeline de sprites (bake_char.py + specs/<clase>.json) y capturas
tests/          *.test.ts unitarias; matrix.ts (36 combinaciones); browser/*.py
docs/           informes, capturas (screenshots_v0.5, comparacion_v04_v05), resultados de balance
```

## Receta: agregar un luchador
`docs/SPRITE_PIPELINE.md` (hornear) → clase en `src/sim/config.ts` (stats, `AbilityDef`, role/strengths/weaknesses/tips) → IA en `src/sim/ai.ts` → `SLOT_ANIM`/`TRAILS`/`CLASS_GLOW` en `atlasSkin.ts` → íconos (`icons.ts`), sonidos (`audio.ts`), `CLASS_COL` (`ui.ts`) → `tests/classes.test.ts`, `tests/roster.test.ts`, `matrix.ts` → `docs/`.

## Limitaciones conocidas (detalle en KNOWN_ISSUES.md)
- Sin medir: FPS/GPU/móvil real, táctil real, audio, balance humano, Safari/iOS. **No hay APK** (SDK bloqueado aquí).
- Coliseo sin rediseñar. Contraataques fuertes en IA vs IA. Espejos Arquero/Pícaro ≈ 2 min. HTML ≈ 17,7 MB.
- Etiqueta `v0.4` creada localmente; su push falló en la migración (reintentar).

## Próximos pasos sugeridos
1. Probar v0.6 a mano (celular, idiomas, clasificatoria, copia de seguridad) y revisar las PR (no fusionadas).
2. Balance con humanos; ajustar contraataques en `src/sim/config.ts` y rehacer matriz.
3. Rediseñar el Coliseo (reutilizar `arenaScene.ts` como base).
4. Compilar el APK en una máquina con Android SDK (`docs/ANDROID_CAPACITOR.md`), firma/ícono propios; **sin publicar ni pagar** sin autorización.
5. Música compuesta/licenciada (CC0) en lugar de la sintetizada.
6. Si algún móvil modesto va lento: regenerar atlas con `--scale 0.5` y/o reducir `MAX_EXTRA`.

## Registro de sesiones
| Fecha | Qué se hizo | Estado |
|---|---|---|
| 2026-12-14 | Migración v0.4 a Claude Code Web | Fusionada a `main` |
| 2026-12-14 | Expansión v0.5 (seis luchadores, arenas, música, Android) | PR abierta, sin fusionar |
| 2026-12-15 | v0.5.1 Pages (iPhone) y v0.5.2 audio | Publicado en Pages; el usuario confirmó que funciona y suena bien |
| 2026-12-15 | v0.6 progresión, clasificación, 6 idiomas, diferenciación de equipos | PR abierta, sin fusionar; Pages actualizado (ver docs/TEST_RESULTS_v0.6.txt) |
