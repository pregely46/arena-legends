# Rediseño audiovisual v0.10.0 (beta) — matriz de requisitos y estado real

Contrato: `PROMPT_MAESTRO_ARENA_LEGENDS.txt` del paquete `ARENA_LEGENDS_PACK_REDISENO_V010.zip` (10 imágenes de referencia, **no incluidas en el juego**).
Estados: **verificado** (hay prueba automática o captura revisada), **implementado** (hecho, sin prueba específica), **parcial** (hecho en parte), **pendiente**, **no aplica**, **bloqueado**.
Qué significa «verificado» aquí: pruebas unitarias/de navegador en Chromium sobre un equipo sin GPU, y capturas **revisadas por la IA** (no por un jugador). No hubo teléfono real, iPhone real, audio escuchado ni jugadores humanos.

## Mapa de pantallas (todas las anteriores siguen alcanzables)
| Destino | Cómo se llega ahora (v0.10) | Antes (v0.9) |
|---|---|---|
| Partida rápida / clasificatoria / entrenamiento | Lobby → selector de modo (caja inferior derecha, ↑↓/ENTER/ESC) → **JUGAR** → `select` | 3 botones separados |
| Online (salas, casual, clasificatoria online, cuenta, ranking online, amigos) | Lobby → modo «Online» → **JUGAR** → `online` → «Cuenta y ranking» (también desde Perfil → «Cuenta online» y Competición → «Ranking online») | botón «ONLINE» |
| Luchadores (ficha) | Lobby → «Luchadores» o «Cambiar luchador» (devuelve al lobby al elegir) | botón PERSONAJES |
| Tienda | Lobby → «Tienda» o la ficha de monedas | botón TIENDA |
| Colección (guardarropa) | Lobby → «Colección»; en la tienda: «Mi colección» / «Ir a la tienda» | botón GUARDARROPA |
| Misiones (desafíos) | Lobby → «Misiones» (insignia con lo no visto) | botón DESAFÍOS |
| Logros | Misiones → «Logros» | botón LOGROS |
| Competición (rangos, historial, personajes, récords) | Lobby → «Competición» | botón CLASIFICACIÓN |
| Perfil | Lobby → tarjeta de perfil | botón PERFIL |
| Configuración | Lobby → engranaje | botón CONFIGURACIÓN |
| Tutorial / copia de seguridad | Configuración (sin cambios) | igual |

## Matriz por apartado del prompt
| # | Requisito | Estado | Notas / evidencia |
|---|---|---|---|
| 0 | Línea base y mapa de pantallas | verificado | tsc limpio, 319/319 unitarias, HTML 33 954 KB; ver `TEST_RESULTS_V010.md` |
| 1 | Sistema de diseño (tokens, botones, paneles, cabecera, saldo) | verificado | `TOK`/`button`/`panel`/`header`/`wallet` en `src/game/ui.ts` y `widgets.ts`; `docs/ART_DIRECTION_V010.md` |
| 1b | Arte compartido (fondo de coliseo, brasas) | implementado | `src/game/hallArt.ts` (Canvas 2D propio, sin recursos externos). Es una ilustración procedural: **más plana que los mockups** |
| 2a | Lobby (ref. 01) | verificado | `menu.ts`; render de luchador 350 px, perfil/rango, navegación lateral, saldo, selector de modo, JUGAR dominante; teclado y táctil probados |
| 2b | Luchadores (ref. 02) | verificado | `characters.ts` + `classPanel` (barras y datos reales de `src/sim/config.ts`); render grande, tira de 6 retratos, «Estilo y consejos», ELEGIR LUCHADOR |
| 2c | Desafíos (ref. 03) | verificado | pestañas HOY / DE LA SEMANA, renovación, progreso exacto, XP real, IR A JUGAR, acceso a Logros; sigue indicando que es local (reloj del dispositivo) |
| 2d | Clasificación (ref. 04) | verificado | umbrales reales de `src/meta/ranks.ts` (el mockup tenía «2500–2499», no se copió); pestañas rangos/historial/personajes/récords; etiqueta «Contra IA · local» y acceso separado al ranking online |
| 2e | Perfil (ref. 08) | parcial | mismo contenido con el nuevo marco, botones y fondo; **no** se rehízo la composición con modelo grande; se agregó acceso a «Cuenta online» |
| 2f | Configuración (ref. 07) | parcial | cabecera nueva y fondo desenfocado; se mantienen las pestañas horizontales (no barra lateral); ninguna opción cambió |
| 3 | Tienda + Armería + Colección (prioridad) | parcial | misma lógica (catálogo, compra con confirmación, idempotencia, vista previa con clips Reposo/Correr/Ataque/Victoria) con nuevo marco, fondo de armería, «Cómo ganar monedas» y «Mi colección ↔ Tienda». **No** se rehicieron las pestañas superiores del mockup ni se agregaron ítems del mockup (no existen en el catálogo) |
| 4a | Precombate (ref. 09) | parcial | `select` conserva su composición (ya tenía dos fichas, arena, dificultad y COMBATIR) con los botones nuevos; no hay emblema «VS» |
| 4b | Sala online | parcial | hereda fondo/botones nuevos; sin rediseño propio |
| 4c | Combate: arena, HUD, VFX (ref. 10) | **sin cambios de arte** | la captura real del combate ya coincide en lo esencial con la ref. 10 (suelo con sol central, 6 columnas, barras, temporizador, barra de habilidades con teclas). No se tocó para no arriesgar la simulación; el audio del combate sí cambió (ver 5) |
| 5 | Audio (cuenta regresiva y hechizos del Mago) | implementado | `docs/AUDIO_V010.md`; prueba de navegador `audio.py` y unitarias de plan de audio; **nadie lo escuchó** |
| 6a | Escenas secundarias coherentes | verificado | logros, online, cuenta, tutorial heredan cabecera/fondo/botones (capturas) |
| 6b | Idiomas | verificado | todas las claves nuevas en los 6 idiomas (`tests/i18n.test.ts`) |
| 6c | Rendimiento | verificado | `TEST_RESULTS_V010.md`: HTML +3,7 %, PWA +4,2 %; fotogramas sin empeorar (software) |
| 6d | PWA / cachés | verificado | `pwa.py`, `pwa_pages.py`; versión visible `v0.10.0-beta+<commit>` |
| 6e | Accesibilidad / efectos reducidos | implementado | las brasas del fondo se apagan con «efectos reducidos» y calidad baja; no se midió contraste con herramienta |
| 7 | Publicación en `/beta/` | ver `HANDOFF.md` | sólo si se cumplen los criterios GO |

## No hecho / diferencias con los mockups (honestidad)
- Los mockups se usaron como **referencia**: no son idénticos. El fondo de coliseo es un dibujo procedural, no una ilustración pintada; el modelo del luchador es el render 3D propio (KayKit CC0) de alta resolución.
- Tienda: no hay pestañas superiores «DESTACADOS/APARIENCIAS/ARMAS Y EQUIPO/PERSONALIZACIÓN», sino la columna lateral de 9 categorías existente. No se agregaron «Filo Solar» ni otros ítems del mockup.
- Configuración mantiene pestañas horizontales; Perfil y Precombate conservan su disposición anterior.
- Combate (arenas Ruinas y Santuario, HUD, VFX): sin cambios de arte en esta entrega.
