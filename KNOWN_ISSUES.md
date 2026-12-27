# KNOWN_ISSUES — ARENA LEGENDS v0.10 (beta)

## Rediseño audiovisual (v0.10)
- ⏸ **Arte congelado** por decisión del dueño (2026-12-26): la calidad gráfica sigue por debajo de las referencias hasta integrar los recursos externos (ver `docs/INVENTARIO_RECURSOS_GRAFICOS.md`). La beta publicada todavía muestra `CLS.DUMMY.NAME` en entrenamiento (ya corregido en la rama; falta republicar `beta/` con autorización).
- ⚠ **El audio nuevo no fue escuchado por ninguna persona** (entorno sin altavoces); sólo se verificó que se decodifica, que el plan de capas es consistente y que ya no hay tonos agudos en el respaldo sintetizado. Puede necesitar ajustes de volumen o carácter.
- ⚠ **Sin pruebas en teléfono real, iPhone real ni GPU.** Los fotogramas medidos son con renderizado por software, sólo útiles para comparar versiones.
- El fondo de coliseo es una ilustración **procedural** (más plana que los mockups de referencia). El combate (arenas, HUD, VFX) no recibió cambios de arte en v0.10.0-beta.
- Tienda: se conservó la columna de 9 categorías (no las 4 pestañas del mockup); Configuración y Perfil conservan su composición anterior con el nuevo marco; el precombate no tiene emblema «VS».
- Perfil/ajustes no usan los renders grandes; el lobby y «Luchadores» usan el render sin capas salvo que haya una apariencia equipada (entonces el sprite animado en vivo).

## Pulido del combate (v0.10.1)
- ⚠ **El ambiente sonoro nuevo no fue escuchado por ninguna persona**: sólo hay mediciones (nivel −33…−39 dBFS RMS, timbre distinto por arena). Si molesta o no gusta, se apaga quitando `applyAmbience()` de `applyMusic()`.
- ⚠ Sigue sin haber pruebas en teléfono, iPhone ni GPU reales; los FPS son de render por software (≈16) y sólo comparan versiones.
- Abierto: ventanas aisladas de ~1,2 s en las que la IA ordena moverse y el luchador casi no avanza (simulación, las 3 arenas); causa no determinada; no se corrigió (`docs/HALLAZGOS_V0101.md`).
- Sobre el hielo del Santuario, los efectos fríos del Mago tienen menos contraste que sobre piedra; siguen visibles. No se cambió sin una persona que lo juzgue.
- `pwa.py` tenía una espera de 6 s frágil (ahora 15 s); la raíz de Pages sigue en v0.9.0.

## Personajes (v0.10, paquetes 08 y 09)
- La renovación del paquete 08 es de **materiales**: la silueta de los luchadores no cambia y la mejora sólo es clara en el Guerrero. El Bárbaro conserva el atlas anterior (el material nuevo lo desteñía y el tinte de equipo lo manchaba).
- No hay mallas nuevas al nivel de las hojas de diseño del paquete 09: requieren modelado y rig profesionales (ver `docs/PERSONAJES_V010.md`).
- Sin verificar en teléfono/GPU reales.

## Combate renovado (v0.10, paquetes 06 y 07, 2026-12-27)
- El marco claro alrededor del suelo viene **pintado en las bases** de las arenas del pack; no es un dibujo del código ni cambia la física.
- Capas frontales, azulejos, emblemas, tira de público y marcos `hud_*` del pack **no se usan** (razones en `docs/COMBATE_V010.md`).
- Los estandartes y antorchas de la parte alta del Coliseo quedan parcialmente tapados por la barra superior del HUD (aceptado: el HUD manda).
- Rendimiento medido sólo con renderizado por software (`docs/perf/RESUMEN.md`): sin GPU ni teléfono real no se afirma ningún FPS real. La memoria de texturas estimada sube ≈3–10 MB por el arte de arena y el atlas de VFX.
- El respaldo `respaldo-antes-combate-v010` es una etiqueta **sólo local** (el entorno no deja subir etiquetas): la copia efectiva es el commit `5b48a67` y la beta publicada previa.

## Integración de arte externo (v0.10, 2026-12-27)
- Las ilustraciones de héroes, apariencias y objetos son **interpretaciones artísticas**, no los sprites exactos del combate (los personajes animados de combate NO se reemplazaron; las arenas de combate tampoco). La tienda lo avisa y ofrece «En combate».
- Los 5 títulos (`cs_ti_*`) no tienen ilustración: son sólo texto por diseño. `rank_unranked` está en el atlas pero ninguna pantalla lo usa todavía (siempre hay rango Bronce III).
- Primera visita a cada pantalla: el fondo aparece con un fundido corto tras decodificarse (con renderizado por software tarda ≈1–3 s; en un teléfono real no medido). Sin GPU ni teléfono real: sin FPS ni memoria reales; la caché LRU limita las texturas de arte (≈25 MB como máximo estimado).
- HTML único (`dist/`) ≈42,6 MB por el arte embebido; la versión publicada es la PWA (≈11,7 MB + arte en archivos, ≈5,7 MB).
- No hay garantía de exclusividad del arte generado con ChatGPT; ver `ASSET_LICENSES.md`.
- Sigue sin probarse en teléfono/iPhone reales; el selector de apariencias del lobby sólo aparece con 2 o más apariencias propias.

## Heredado de la v0.9

## PWA / instalación móvil (v0.9)
- ⚠ **No probada en un teléfono real ni con GPU.** Verificado en Chromium (escritorio y emulación de iPhone): manifiesto, íconos, service worker, caché, juego sin conexión, actualización, avisos. Sin verificar: instalación real en Android/iOS, aspecto de las pantallas de inicio de iOS (se muestran sólo con la PWA instalada y exigen coincidir exactamente con el tamaño del aparato; un modelo no listado queda sin pantalla de inicio propia), Wake Lock, bloqueo de orientación y FPS móviles.
- **iOS:** instalar sólo desde Safari (Compartir → Añadir a pantalla de inicio); Safari puede borrar datos de sitios sin usar ≈7 días si NO están instalados; el bloqueo de orientación se ignora (iOS gira con el aparato).
- **Primera visita ≈27 MB** (10 MB de HTML+audio, 4 MB de luchadores residentes, 13 MB en segundo plano): mejor con Wi‑Fi. Cada actualización de código baja ≈10 MB (el audio de Pixabay sólo puede viajar dentro del HTML).
- **La PWA es la versión pública (raíz) desde el 2026-12-19**; `beta/` es el entorno de prueba y `v0.7/` el respaldo. Las tres comparten origen (`localStorage` común: un mismo perfil `arenaLegends.*` sirve a las tres). Si hubiera que volver atrás: `scripts/rollback-pages-root.sh`.
- **Cuentas (Supabase) y economía online no se probaron en vivo** en esta publicación (el entorno sólo permitió Pages y el servidor de partidas); el cliente es el mismo de v0.8 y sus pruebas locales siguen pasando. Probar un inicio de sesión real desde el celular.
- **App nativa (Capacitor):** APK sin compilar (no hay SDK de Android aquí). Para el modo online en la app nativa el dueño debe agregar `https://localhost` a `ALLOWED_ORIGINS` en Render (el control de origen no se debilitó). `appId` sigue siendo `com.example.arenalegends`. Google Play requiere cuenta de pago: no se hizo.
- Con el usuario en pleno combate no se muestra ningún aviso; una actualización queda esperando hasta volver al menú (o hasta reabrir la app).

## Modo online (v0.8)
- **Límite físico del online (v0.8.8, medido):** con RTT ≥ 150 ms (el real del dueño a Ohio: 272–340 ms) el sistema actual muestra saltos del rival en 10–30 % de los cuadros (banco con conductor automático) y ≈ 9–11 % de golpes mal vistos; ninguna estrategia de código evaluada (filtros B/C/D, interpolación, compensación estimada) lo corrige sin perder precisión. Solución probable: servidor cercano (São Paulo), pendiente de medición real y de autorización del dueño. El RTT que usa D incluye el retraso del hilo principal del navegador: un equipo muy lento lo sobreestima.
- **Filtro visual del rival (v0.8.7, experimental, apagado por defecto):** mejora la suavidad medida pero el rival se dibuja ≈ 20–50 px detrás de lo que usa el hit-test del cliente: a RTT alto ≈ misma precisión de golpes cuerpo a cuerpo, **peor contacto visual de proyectiles**, y a RTT bajo (≈ 100) **peor precisión** en general. No se habilitó para clasificatorias. Sin prueba humana ni GPU real. Ver `docs/FLUIDEZ_V08_7.md`.
- **El `Predictor` mezcla estado simulado y estado visible (v0.8.7, documentado, sin cambiar):** `absorb()` mueve posiciones del `Match` predictivo; medido: la simulación del cliente coincide con el servidor en el 83 % de los golpes cuerpo a cuerpo a RTT 250 (90 % con replay puro, pero con tirones de hasta ≈ 4700 px/s). Ver §5 y §7 del informe.
- **Corrida atípica en Ruinas junto a la columna (v0.8.7, sin causa determinada):** 1 de 12 corridas de `netcombat` (Asesino vs Pícaro, RTT 250) mostró 54 % de cuadros con salto espurio y p99 4561 px/s **también sin filtro** (estrategia A); 5 repeticiones (10 espectadores, `docs/auditoria_datos/combate_v087/reproduccion_ruinas/`) dieron A 11–18 %. Puede ser una corrección grande del predictor junto a la columna o un artefacto del banco; pendiente de investigar con `SERIES=` (ver cabecera de `tests/netcombat.ts`).
- **Fluidez (v0.8.6):** con RTT ≈ 350 ms y un rival que cambia de dirección ≈ 10 veces por segundo (stick táctil) el error de predicción del rival ronda 20–25 px y se ve como correcciones; es límite de latencia (ver `docs/FLUIDEZ_V08_6.md`). Las habilidades de desplazamiento del rival se ven como teletransporte (no se predicen). Medido solo en laboratorio.
- **Fluidez (v0.8.5):** segunda vuelta medida solo en laboratorio (ver `docs/FLUIDEZ_V08_5.md`); no hay FPS de iPhone ni datos de Render real. Con CPU estrangulada el servidor envía menos estados (coalesce), por diseño. El HTML sigue pesando ≈ 34,8 MB (audio no puede ir en archivos versionados; la división de sprites no se aplicó).
- **Fluidez (v0.8.4):** medida solo en laboratorio (latencia emulada, sin GPU ni iPhone). El rival se dibuja algo más rezagado tras un cambio de dirección a cambio de no «pegar saltos» (ver `docs/FLUIDEZ_V08_4.md` §4). Límite físico: ping ≈ 200–250 ms a Ohio (región fija del plan gratuito); arranque en frío ≈ 1 min tras 15 min de inactividad. Para medir en el celular: `?netdebug=1`.
- **Bucle 1008 por stick táctil (v0.8.3, corregido en código, sin confirmar en iPhone real):** el movimiento fraccionario se rechazaba como `bad_message`; ver `CHANGELOG.md`. No se probó el stick físico: la prueba usa los mismos valores que `stickVector` pero sin dedo real.
- **Bucle 1008 tras un corte (v0.8.2, corregido en código, sin confirmar en Render real):** ver `CHANGELOG.md`. Si reaparece, el log de Render ahora dice la causa exacta (`violación … cupo mensajes/tramas`).
- **Trabas en el iPhone (v0.8.1, sin causa única demostrada):** la primera prueba real (iPhone + Chrome, ping ≈220–250 ms a Ohio) mostró cortes. Con ese ping la predicción del cliente se corrige a menudo (error medio 40–50 px a 250 ms en el laboratorio) y no hay compensación de lag; además un cuelgue de la conexión pausa la partida de **ambos** hasta 12 s por jugador. No se pudo medir la CPU de Render ni el rendimiento real del iPhone; los ajustes de v0.8.1 atacan las causas probables, pero hace falta otra prueba real y, si persiste, los logs de Render (cada corte queda registrado).
- ⚠ **Nunca se probó contra Render ni Supabase reales** (hosts no alcanzables desde el entorno de desarrollo). Todo se verificó con el servidor real local, un PostgreSQL 16 local con las migraciones reales y un doble que imita la API HTTP de Supabase. Los límites reales (correos de confirmación por hora, políticas de contraseña, tiempos) pueden diferir.
- ⚠ **Tampoco en celulares físicos ni entre humanos reales en redes móviles distintas.** Los dos clientes de prueba son navegadores independientes (Chromium y WebKit emulando iPhone) en la misma máquina.
- **Arranque en frío de Render (plan gratuito):** tras 15 min sin uso el servidor se duerme; la primera conexión tarda ≈30–60 s. El juego lo explica («Preparando el servidor online…», con cancelar). No hay pings artificiales a propósito.
- **Sin compensación de lag:** el jugador con más latencia actúa más tarde; con 250 ms de ida y vuelta el error de predicción medio fue ≈42 px (ver `docs/LOAD_TEST_v0.8.txt`). La pérdida de paquetes se simuló como retardo de retransmisión de TCP, no como pérdida real.
- **Anticheat básico, no infalible:** servidor autoritativo y validaciones, pero no detecta bots que envíen entradas válidas, ni varias cuentas de una misma persona (el tope de 5 partidas clasificatorias por pareja en 24 h mitiga el trueque de victorias).
- **Economía online ≠ economía local:** empezar una cuenta online parte de cero (regalo de bienvenida de 300 monedas); lo ganado offline no se transfiere (el almacenamiento local es editable y no es confiable).
- **Recuperación de contraseña:** se envía el correo, pero el regreso desde el enlace a la pantalla del juego no está integrado.
- **No implementado:** banners de perfil, clase favorita elegible (se usa la más jugada), temporadas, repeticiones, espectadores, chat/voz (excluidos a propósito), 2v2 online.
- Primera partida online de una sesión: se descarga y compone el retrato del rival; en móviles lentos puede notarse unos instantes.
- Los códigos de sala de 6 caracteres tienen ≈ 9·10⁸ combinaciones; hay límite de intentos fallidos (8/min), pero una sala privada no es un secreto fuerte: no compartas el código públicamente.

## Tienda, economía y personalización (v0.7)
- ⚠ **La economía es local y editable:** monedas, gemas e inventario viven en `localStorage`; quien abra las herramientas del navegador puede cambiarlos. **No es una economía segura** (ver `docs/ECONOMIA_V07.md`). La interfaz ya habla con un `ShopService` para poder validarlo en un servidor, que no existe.
- **Peso:** el HTML de producción creció +8,4 MB (+32 %) y el heap de JS ≈ +26 MB por los atlas de cuerpo + capas. La memoria de textura por clase también sube (cuerpo + capas); las capas no usadas se descargan. **No se midió en un celular real.**
- **Sólo cambia la apariencia, no hay poses ni animaciones nuevas:** las «celebraciones» son efectos de la pantalla de victoria, no poses distintas. No hay cascos/pecheras intercambiables (el casco va dentro del cuerpo horneado); el equipamiento modular son capa, mano secundaria, carcaj y arma.
- **Recoloreo del cuerpo con límites:** funciona por rangos de color; en el Mago y el Arquero sólo se recolorean zonas seguras (sombrero, cuero, gemas) para no teñir la piel. Las capas teñidas por una apariencia pierden el color de equipo (la identificación del equipo queda en anillo, marcador, barra y retrato).
- **Vista previa de tarjetas con CPU:** las miniaturas se componen en un lienzo (no en la GPU) la primera vez que se abre una categoría; en un teléfono lento puede verse un instante el fondo antes de la imagen.
- **No implementado:** banners de perfil, clase favorita elegible (el perfil sigue mostrando la más jugada), compra con dinero real (a propósito), diferenciación de la apariencia entre «jugador» y «rival» más allá de lo ya descrito, y cualquier objeto de temporada.
- **Pantalla de victoria:** el retrato del jugador muestra su equipamiento real; el personaje de cuerpo entero con su pose de victoria se ve en el Guardarropa (botón «Victoria»), no en los resultados.
- **Pruebas en WebKit:** con Playwright en Linux (emulando iPhone 14 horizontal), sin audio. **No se probó en un iPhone ni un Android reales.**

# (v0.6)

## Progresión, clasificación e idiomas (v0.6)
- **Todo es local:** el progreso vive sólo en el navegador de este dispositivo; se pierde al borrar datos del navegador, cambiar de dispositivo/navegador o jugar en modo privado. **No hay sincronización ni cuentas**; la copia de seguridad (Ajustes → Datos) es manual.
- **La clasificación es contra la IA, en este dispositivo.** No hay jugadores reales ni ranking mundial, y los puntos son editables por quien manipule el almacenamiento local (aceptable: nada de esto da ventajas a nadie más).
- **Desafíos diarios/semanales usan el reloj del dispositivo:** adelantarlo puede adelantar la renovación (atrasarlo no da retos nuevos). Sin servidor que lo verifique.
- **Equilibrio de puntos sin probar con humanos:** la dificultad de llegar a Leyenda (≈350 partidas con 60 % de victorias) es un cálculo, no una medición. Los valores están en `src/meta/ranks.ts`/`xp.ts`.
- **Traducciones no revisadas por nativos** (en, pt, fr, it, de): pueden sonar poco naturales. Los textos largos (alemán/francés) se reducen automáticamente (`fit`) y se revisaron en capturas de escritorio y de un teléfono en horizontal, pero **no en dispositivos reales**.
- **Texto pequeño en teléfonos:** el juego se dibuja en 1280×720 y se escala; en un teléfono horizontal de ≈844 px los textos más chicos (explicaciones de rangos, notas de pie) quedan alrededor de 6–8 px CSS. Los botones y el combate sí son cómodos; para el resto existe Ajustes → Accesibilidad → Texto grande (×1,15). Pendiente: rediseño de tipografías mínimas para móvil.
- Los efectos «calidad media/baja» y «efectos reducidos» reducen partículas, sacudida, destellos y pausa de impacto; **su efecto en FPS no se midió en un celular real** (sólo se midió el coste de CPU en Chrome sin GPU).
- La recoloración de equipo requiere WebGL; sin él se conservan anillos y marcas (también legibles).
- El avatar y los cosméticos usan íconos dibujados por código/glifos; no son arte final.


## Audio (v0.5.2)
- **Nadie escuchó el resultado.** Elección de muestras por nombre/duración; balance de volúmenes entre música, muestras y síntesis, y el *ducking*, sin evaluar a oído. Ajustes en `src/game/audioPlan.ts` (`gain`, `synth`, `duck`) y `AudioEngine`.
- **iPhone real sin probar:** el flujo de música (`<audio>` + `MediaElementAudioSource`, activación de la pista de combate con el primer toque) sigue las reglas conocidas de iOS pero no se ejecutó en iOS. Si la música no suena en Safari, el juego sigue con efectos y la música de combate sintetizada. WebKit de Linux no tiene MP3 ni audio: no sirve para esto.
- El silenciador físico del iPhone silencia el audio web.
- El HTML pesa ≈ 25,4 MB (música y efectos incrustados); la primera carga en datos móviles es más lenta.
- Las pistas de Pixabay no están en el repo: un checkout limpio compila sin ellas (música de combate sintetizada, menú en silencio) hasta regenerar `assets-src/audio-private/` con `tools/audio/prepare_audio.py`. Las pistas incrustadas en el HTML público son extraíbles.
- Bucle de música: la pista termina con fundido y reinicia (no hay punto de bucle perfecto). El instante exacto de apoyo del pie respecto del sprite no se midió.
- Los sonidos mágicos, rugidos, UI y jingles siguen siendo sintetizados.

## iPhone / Safari (v0.5.1)
- **No probado en un iPhone real**: sólo WebKit de Linux (Playwright). Sin medir rendimiento, memoria ni audio en iOS; sin multitáctil real en WebKit.
- Abrir el HTML como archivo en el iPhone (vista previa de Archivos, apps) no ejecuta JavaScript: usar la URL de GitHub Pages (`docs/DESPLIEGUE_GITHUB_PAGES.md`). Pages requiere activación manual en Settings.
- Un toque más corto que un cuadro (≈16 ms) sobre el botón de ataque básico podría no registrarse (el básico es de mantener); los toques humanos duran ≥ 40 ms. No se cambió.
- El silenciador físico del iPhone silencia el audio web.

## Novedades de v0.5 (pendientes / sin verificar)
- **APK no compilado:** el proyecto Capacitor existe pero `dl.google.com` está bloqueado y no hay Android SDK; sin APK de prueba. Faltan firma, icono y ficha (no se publicó ni compró nada). `appId` `com.example.arenalegends` es provisional.
- **Coliseo Antiguo sin rediseñar** (se reutilizó el arte de v0.4).
- **Contraataques marcados** (IA vs IA, normal, Coliseo): Arquero > Mago ≈ 90 %, Asesino > Arquero ≈ 88 %, Mago > Pícaro ≈ 87 %. Fácil: Asesino 19 % global. Arquero en Santuario 34 %. Ver `docs/V04_VS_V05.md`. No se fuerza 50 %; revisar con jugadores.
- **Espejos largos:** Arquero ≈ 116 s y Pícaro ≈ 126 s (juego a distancia sin cierre).
- **Memoria/FPS:** HTML ≈ 17,7 MB; con 4 atlas cargados el pico de texturas se estima ≈ 100 MB (calculado, no medido en GPU/móvil). La carga a demanda de un atlas nuevo puede notarse como una pausa breve en móviles lentos.
- **Asesino y Pícaro** comparten modelo base (se distinguen por tinte, capucha y arma).
- **Música/sonido:** sintetizados; no se escucharon ni evaluaron aquí.
- **`npm audit`:** `tar` (transitiva de `@capacitor/cli`, sólo desarrollo) con aviso; no entra en el juego.
- La etiqueta git `v0.4` se creó localmente; su `push` falló durante la migración ("remote end hung up").

---
(Resto: lista de v0.4, vigente salvo lo indicado arriba.)

## Sin verificar (no hay GPU, ni dispositivos reales, ni parlantes en el entorno de desarrollo)
- **FPS reales y memoria de GPU:** se midió sólo CPU en Chrome con WebGL por software. No se afirma 60 FPS. Las texturas de los dos personajes suman ≈64 MB (calculado, no medido en un teléfono). Si un móvil modesto falla: regenerar con `--scale 0.5` (≈28 MB).
- **Táctil en celular real:** probado con toques simulados por CDP en Chrome de escritorio (45 comprobaciones, incluyendo borde de pantalla, cancelaciones y multitáctil). No se probó tamaño real de dedos, latencia, gestos del sistema, notch ni teclado virtual.
- **Sonido y música:** no se pueden escuchar aquí. El audio es el de v0.3 (sintetizado); no se agregó música nueva.
- **Capacitor / Google Play:** v0.5 generó el proyecto Android pero no lo compiló (ver arriba).
- **Script de Blender (`tools/sprites/blender_bake.py`):** no ejecutado (Blender no instalado). Es un punto de partida.
- **Balance con personas:** sólo IA contra IA (`docs/BALANCE_RESULTS_v0.4.txt`).
- Navegadores distintos de Chrome, Safari/iOS, pantalla completa, teclado físico real.

## Arte
- El Caballero es mayormente gris (colores originales de KayKit). Se reutilizan algunas poses (barrera del Mago = pose de bloqueo).
- (v0.5: ya hay seis luchadores con sprites.)
- La arena conserva la geometría y la estructura de v0.3: sólo cambió el suelo. No hay multitud animada, arcos ni columnas nuevas.
- La caída del Guerrero al morir puede terminar cerca del borde superior de la arena, debajo de la barra de vida.
- Con FPS bajos (software), 12 cuadros de carrera a ≈15 fps no se aprecian con fluidez: no se pudo juzgar el "pie que patina" a velocidad real.

## Interfaz
- HUD, selección, estadísticas y ajustes siguen el diseño de v0.3 con retratos nuevos; **no hay un rediseño nuevo** de esas pantallas (sí del menú principal: vista previa con modelos 3D).
- Los menús no tienen música. El remapeo de teclas requiere teclado físico.

## Balance
- Guerrero espejo normal/difícil ≈33 s (< 40 s de referencia). Guerrero vs Mago fácil: el Guerrero gana 31 % contra 8 % de v0.3, pero el Mago fácil sigue dominando al Guerrero difícil en juego cruzado ("Guerrero normal vs Mago difícil" 35 %).
- Mago contra Mago: IA difícil vs normal 66 %.

## Piloto de música/sonido (v0.10.1-piloto, no publicado)
- **Nada de esto fue escuchado por una persona** ni probado en celular real/auriculares: sólo mediciones y navegador sin GPU. Las reacciones de voz y el silbido son sintéticos y pueden sonar artificiales.
- Los gestos reutilizan poses del atlas (`bash`, `heavy`, `snare`, `pierce`) más una capa de transformación: no son animaciones nuevas; con un atlas fijo ese es el límite.
- La pista candidata tiene **procedencia/licencia sin confirmar**; no puede entrar a ninguna compilación pública.
- El selector Original/Piloto es temporal y no existe en las compilaciones públicas. Sólo Guerrero y Arquero.

## Producto
- El ranking es local y editable desde el almacenamiento del navegador (sin anti-trampa, a propósito). Los datos viven en `localStorage`.
- El HTML pesa ≈8,3 MB (los atlas WebP van en base64).

## Pruebas ejecutadas (compilación final del 2026-12-14)
- `npx tsc --noEmit`: sin errores.
- `npx tsx --test tests/*.test.ts`: 129/129.
- Navegador (Chrome real, WebGL por software): keyboard 30/30, extremes 24/24, skin 11/11, ranked 23/23, touch 45/45 sobre la compilación de producción; sprites 52/52 sobre la compilación de desarrollo (`__ATLAS`).
- **Automatizado vs. requiere una persona:** todo lo anterior es automático. Requiere una persona: sensación de manejo, fluidez de animaciones, audio, táctil en celular real, diseño visual, balance humano.
