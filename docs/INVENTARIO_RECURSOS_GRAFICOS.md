# ARENA LEGENDS — Inventario de recursos gráficos (v0.10)

> **Para:** ChatGPT (generación de arte) · **De:** Claude Code (integración en Phaser) · **Dueño:** Mauro
> **Estado:** el apartado gráfico está **congelado**. No se modifica nada visual hasta recibir estos recursos. Todo lo hecho en v0.10 (menús, lobby, audio, sistema de diseño) se conserva y sigue siendo el esqueleto sobre el que se colocará el arte nuevo.
> Las medidas salen del código real (`src/sim/config.ts`, `assets/sprites/*/manifest.json`, `src/game/*`); no son estimaciones.

## 0. Cómo leer este documento

1. Sección 1 = reglas que valen para **todos** los recursos (formato, color, alfa, nombres, peso).
2. Secciones 2 a 9 = un bloque por tipo de recurso, con tabla de medidas exactas.
3. Sección 10 = **fases y prioridad**: qué conviene pedirle a ChatGPT primero (alta factibilidad) y qué es de riesgo (animaciones con muchos cuadros).
4. Sección 11 = integración (dónde cae cada archivo y qué hago yo con él).
5. Sección 12 = lista de aceptación: un recurso que no cumple se devuelve.

Las imágenes de referencia (los 10 mockups del paquete v0.10) son **sólo referencia de calidad**: no se copian ni se incluyen en el juego, y ningún recurso puede imitar marcas, personajes, interfaces o logotipos de terceros. **Todo debe ser original.**

---

## 1. Reglas generales (todos los recursos)

| Tema | Requisito |
|---|---|
| Formato de entrega | **PNG-32** (RGBA, 8 bits por canal), sRGB, sin perfil ICC incrustado, sin entrelazado. Yo los convierto a WebP/PNG-8 al empaquetar. Los fondos opacos pueden ir como PNG-24 o JPG calidad ≥ 92 (yo los recomprimo). |
| Alfa | **Straight alpha (NO premultiplicado)**. Sin halo blanco/negro en los bordes (el borde debe estar limpio sobre transparente). Los elementos «transparentes» deben tener fondo **realmente transparente**, nunca un tablero de ajedrez dibujado ni fondo de color plano. |
| Resolución | Las medidas de las tablas son **exactas** (píxeles). No entregar tamaños aproximados ni «el doble»: si se quiere más resolución, avisar y se acuerda. |
| Fondo de las piezas sueltas | Transparente y **recortado limpio**. Sin sombras proyectadas horneadas salvo donde se indique (las sombras de suelo las pone el juego). |
| Texto en las imágenes | **Prohibido** (ni letras, ni números, ni logotipos, ni marcas de agua). Todo texto es de la interfaz y está en 6 idiomas. |
| Interfaz horneada | Prohibido: ningún fondo puede traer botones, barras, paneles ni marcos de UI dibujados (los dibuja el juego para poder traducir y adaptar a cada pantalla). |
| Estilo | Fantasía de arena de combate, pintado/estilizado de alta calidad, contornos definidos, materiales creíbles (piedra, bronce, cuero, tela, cristal). Coherente entre TODOS los recursos: una sola «mano». |
| Luz | **Luz principal arriba-izquierda, cálida** (≈ 315°, elevación media). Sombras suaves hacia abajo-derecha. Luz de relleno fría. Igual en personajes, columnas, armas e iconos. |
| Paleta | Base cálida: piedra arena/ocre, bronce, rojo carmesí y azul cobalto como colores de equipo, oro `#e2b848` como acento. Santuario: azules glaciales y cian. Colores de clase (referencia en `src/game/ui.ts` `CLASS_COL`). Evitar saturación plana: siempre con variación de valor. |
| Perspectiva general del juego | Cámara **casi cenital (vista 3/4 alta)**. Manifiesto del pipeline: `elevation: 22` (≈ 22° de inclinación respecto de la vertical). El suelo casi no tiene escorzo; los objetos verticales (columnas, personajes, banderas) se ven **de frente y de pie**, con un poco de su parte superior visible. Ver cada tabla para la excepción de los fondos de menú. |
| Nombres de archivo | `minusculas_con_guion_bajo`, sin espacios ni acentos. Patrón por sección (ver tablas). Un archivo = un recurso. |
| Peso | Orientativo por pieza en la columna «Peso máx.» (ya optimizado). Presupuesto total del juego: HTML hoy ≈ **35,2 MB**; margen aceptado **+10–15 %** (≈ 4–5 MB netos ya comprimidos) y memoria de texturas ≈ **64 MB** activos. Por eso los fondos se cargan **de a uno por pantalla**. |
| Entrega | Una carpeta por sección, con un `LEEME.txt` que liste los archivos y cualquier desvío de las medidas. Un `.zip` por fase (Sección 10). |
| Licencia | Entregar sólo arte propio/generado con derechos de uso comercial garantizados para el dueño; declarar herramienta y fecha. Se registra en `ASSET_LICENSES.md`. |

### 1.1 Encuadre de pantalla (importante para TODOS los fondos)

- El lienzo lógico del juego es **720 px de alto** y entre **1280 y 1720 px de ancho**, según la proporción de la pantalla del jugador (16:9 = 1280; teléfonos alargados hasta 1720).
- El contenido de la interfaz está diseñado para la **franja central de 1280 px**; se centra con un desplazamiento (`off = (ancho − 1280) / 2`, máx. 220 px por lado).
- Por eso **todo fondo se entrega a 1720×720**: la franja central (x = 220 … 1500) es el «encuadre 16:9» y las **bandas laterales de 220 px** son atmósfera que continúa la escena (sin elementos importantes ni detalles que el jugador necesite ver).
- Toda coordenada de las tablas «en 1280» se traslada sumando 220 px dentro de la imagen de 1720.

---

## 2. Fondos de cada pantalla

**Medida exacta de cada fondo: 1720 × 720 px, opaco (sin alfa), PNG-24/JPG q92.** Vista: escena arquitectónica **en perspectiva frontal de cámara baja** (como una gran sala/arena vista desde el centro), distinta de la cenital del combate: es sólo decorado de menú. Luz cálida, profundidad, atmósfera (polvo, rayos de luz). Sin personajes (los héroes se dibujan encima).

**Zonas de seguridad (coordenadas dentro de 1720×720; se suman 220 a las de 1280):**
- **Columna de navegación izquierda** (x 244–544, y 120–540): debe quedar **calma y oscura** (valor medio-bajo, poca textura) para leerse el menú encima.
- **Héroe de lobby:** pies en (790, 556), 350 px de alto → el centro del fondo (x 600–980) debe ser un **escenario despejado** con un punto de luz detrás (aura).
- **Panel derecho** (x 1000–1500 en 1720; selector de modo, JUGAR): zona tranquila a la derecha.
- Cabecera (y 0–80) y pie (y 640–720): permiten degradé oscuro; el juego añade viñeta, no la hornees muy fuerte.

| # | Archivo | Pantalla (escena) | Contenido / mood | Notas específicas | Peso máx. |
|---|---|---|---|---|---|
| 1 | `bg_lobby.png` | Lobby (`menu`) | Gran interior del Coliseo visto desde la arena hacia las gradas: arcos, columnas, estandartes, antorchas; luz dorada al fondo | Héroe al centro (ver zonas). Es la pieza más importante. | 300 KB |
| 2 | `bg_roster.png` | Luchadores (`characters`) | Salón de campeones: pedestal/plataforma circular a la izquierda-centro, nichos con armas, estandartes | Héroe de 430 px con pies en (580, 566) → plataforma ahí. Derecha libre para el panel de habilidades. | 300 KB |
| 3 | `bg_missions.png` | Misiones (`challenges`) | Tablón/sala de encargos del gremio: muro de piedra con pergaminos y lámparas | Sin pergaminos legibles. Centro y derecha sobrios para las tarjetas. | 250 KB |
| 4 | `bg_ranking.png` | Competición (`ranking`) | Salón de trofeos/ligas: nave larga con escalinata y estandartes, luz cenital | Debe aceptar la insignia grande (220 px) a la izquierda y la lista a la derecha. | 250 KB |
| 5 | `bg_armory.png` | Tienda / Colección (`shop`) | Armería: rastreles de armas, armaduras en maniquíes, mostrador de herrero, brasero | Las tarjetas de ítems (184×226) cubren el centro; mantener detalle sólo en los bordes. | 300 KB |
| 6 | `bg_hall_dim.png` | Configuración, Perfil, Cuenta, Logros, Tutorial | Versión **más oscura y desenfocada** de la sala del lobby (valor ≤ 35 %) | Hace de fondo para pantallas con mucho texto: contraste bajo, sin detalle fino. | 150 KB |
| 7 | `bg_versus.png` | Pre-combate / selección | Dos pilares/portones enfrentados con luz azul (izq.) y roja (der.), foso central | Mitades simétricas: izquierda = jugador (azul), derecha = rival (rojo). | 250 KB |
| 8 | `bg_online.png` | Salas online | Anfiteatro nocturno con cielo estrellado y banderas de varias naciones **inventadas** | Sin escudos reales de países. | 250 KB |
| 9 | `bg_results_win.png` | Resultados (victoria) | Arena al amanecer, luz dorada, confeti de polvo, laureles | Centro despejado para los textos. | 250 KB |
| 10 | `bg_results_lose.png` | Resultados (derrota) | Misma arena al atardecer, tonos fríos/apagados, humo | Mismo encuadre que 9 (se intercambian). | 250 KB |
| 11 | `bg_loading.png` | Carga / arranque (`boot`) | Portal del Coliseo cerrado, luz tras las rendijas, sin logo | Centro libre para el logo y la barra. | 200 KB |

Opcional (fase 3): `bg_season.png` (temporadas competitivas v0.10+), `bg_tutorial.png`.

---

## 3. Arenas (suelo, bordes y entorno de combate)

**Geometría fija (no se mueve; la simulación manda):** coordenadas en el lienzo de 1280×720. El sistema de colisión y la navegación leen `src/sim/config.ts`; el arte debe **encajar** con ellas, no al revés.

| Arena (id) | Suelo jugable (x0,y0)–(x1,y1) | Tamaño de suelo | Aparición (J1 / J2) | Obstáculos (centro x,y · radio) |
|---|---|---|---|---|
| `coliseum` Coliseo Antiguo | (130,112)–(1150,628) | 1020×516 | (210,370) / (1070,370) | 6 columnas r=30: (405,235) (875,505) (875,235) (405,505) (640,180) (640,560) |
| `ruins` Ruinas del Reino | (130,112)–(1150,628) | 1020×516 | (200,370) / (1080,370) | 8 bloques simétricos (rotación 180° respecto al centro (640,370)): r 34, 24, 20, 26 en (520,220) (470,265) (425,308) (310,520) y sus 4 opuestos |
| `sanctuary` Santuario de Hielo | (190,112)–(1090,628) | 900×516 | (260,370) / (1020,370) | 5 piezas: cristal central r=52 en (640,370); agujas r=24 (390,220), r=22 (520,545), r=24 (890,520), r=22 (760,195) |

Los fondos de arena se entregan como **capas separadas** para poder dibujar personajes entre ellas (orden de profundidad por `y`):

| Capa | Archivo (por arena `<a>` = coliseum / ruins / sanctuary) | Medida exacta | Alfa | Perspectiva | Detalle |
|---|---|---|---|---|---|
| Base (suelo + muros + gradas) | `arena_<a>_base.png` | **1720 × 720** | Opaco | Cenital 3/4 alta | La región de suelo jugable coincide **al píxel** con la tabla (offset +220 en x). Alrededor: muro bajo/borde, gradas con público (estático) en las 4 caras, vista desde arriba-frente. Sin columnas, sin antorchas, sin banderas, sin personajes, sin sombras de objetos (van aparte). |
| Textura de suelo repetible | `floor_<a>_tile.png` | **512 × 512** | Opaco | Cenital pura | **Tileable** (sin costura en los 4 bordes). Lo uso para extender/variar el suelo y para alfombras de menú. Piedra gastada, arena, grietas. |
| Marcas de suelo | `floor_<a>_decal.png` | **1720 × 720** | **Con alfa** | Cenital | Emblema central, líneas de arena, manchas, sangre/hollín suaves, **sólo sobre el suelo**. Sirve de capa por encima de la base. |
| Viñeta / luz | `arena_<a>_light.png` | **1720 × 720** | Con alfa (escala de grises + alfa) | — | Rayos y pozos de luz (modo ADD) y oscurecimiento de bordes. |
| Muro frontal / primer plano | `arena_<a>_front.png` | **1720 × 720** | Con alfa | Frontal | Sólo el elemento que debe tapar a los personajes cerca del borde inferior (barandilla, columnas de primer plano). Transparente en el resto. |

**Temas:**
- **Coliseo**: arena dorada, suelo de losas ocres con emblema central (disco con dos espadas), gradas con público cálido, estandartes rojo/azul.
- **Ruinas**: muralla derruida, hierba y enredaderas entre losas, cielo nublado, luz fría de día.
- **Santuario de Hielo**: suelo de hielo pulido con reflejos, cristal central brillante, cuevas azules; más estrecho (franja lateral de 190 px de roca/hielo a cada lado).

Peso máx.: base 350 KB, front/decal/light 120 KB cada una, tile 80 KB.

---

## 4. Columnas, obstáculos y elementos decorativos

Todas las piezas son **sprites sueltos con transparencia**, vista **frontal baja con tapa superior visible** (ver Sección 1), luz arriba-izquierda, **sin sombra horneada** (el juego proyecta la sombra elíptica).
**Punto de anclaje:** el **centro de la base** (donde la pieza toca el suelo). Debe indicarse en `LEEME.txt` en píxeles desde el borde superior-izquierdo, o respetar la regla: *ancla = centro horizontal, a 18 px del borde inferior*.

La **huella en el suelo** (círculo de colisión, diámetro = 2 × radio) debe coincidir con la base visual del objeto.

| Pieza | Archivo | Medida (px) | Huella de base | Notas |
|---|---|---|---|---|
| Columna del Coliseo | `deco_coliseum_column.png` | 140 × 200 | Ø 60 (r = 30) | Fuste con canales, basa y capitel; visible su tapa; ancla (70, 182). |
| Bloque de muralla grande (r 34) | `deco_ruins_wall_l.png` | 140 × 160 | Ø 68 | Muro derruido, hierba. |
| Bloque de muralla mediano (r 24) | `deco_ruins_wall_m.png` | 110 × 130 | Ø 48 | Variante. |
| Bloque de muralla chico (r 20) | `deco_ruins_wall_s.png` | 100 × 120 | Ø 40 | Variante. |
| Pilar caído (r 26) | `deco_ruins_pillar.png` | 120 × 140 | Ø 52 | Mitad en pie, mitad quebrado. |
| Cristal central (r 52) | `deco_sanctuary_crystal.png` | 230 × 280 | Ø 104 | Cristal grande emisivo, translúcido en bordes. |
| Aguja de hielo (r 22–24), 2 variantes | `deco_sanctuary_spike_a.png`, `_b.png` | 120 × 170 | Ø 48 | |
| Antorcha de pared/suelo | `deco_torch.png` | 48 × 96 | — | Sin llama (la llama es partícula). |
| Brasero | `deco_brazier.png` | 96 × 110 | — | Sin llama. |
| Estandarte rojo / azul | `deco_banner_red.png`, `deco_banner_blue.png` | 80 × 160 | — | Sin emblema de terceros; emblema original (espadas cruzadas / estrella). |
| Emblema central del suelo | `deco_emblem_<a>.png` | 420 × 260 | — | Cenital, alfa; óvalo en proporción 1.6:1 (se aplasta sobre el suelo). |
| Público (tira) | `deco_crowd_strip.png` | 1720 × 120 | — | Tira repetible horizontal con alfa, siluetas varias, sin rostros definidos. |
| Humo de brasas / chispa / brillo | `fx_ember.png`, `fx_spark.png`, `fx_glow.png`, `fx_smoke.png` | 64×64 / 32×32 / 128×128 / 128×128 | — | Escala de grises sobre alfa (el juego los tiñe y mezcla en ADD). |

---

## 5. Armas, escudos y equipamiento

### 5.1 Arte de ítem (tienda, colección, vista previa) — **FASE 1, alta factibilidad**

- Una imagen por ítem del catálogo: **512 × 384 px, PNG-32 con alfa**, objeto centrado, sin fondo, ocupando como máximo 440×330 (margen de 36 px), vista **3/4 frontal ligeramente cenital** (como si estuviera sobre un mostrador), luz arriba-izquierda, brillo de borde (rim) sutil. Sin sombra de suelo (la pone el juego). Se muestra a ≈ 164×118 en la tarjeta y a 430×230 en el panel de vista previa.
- Archivo: `item_<id>.png` con el **id exacto** de la tabla. Peso máx.: 60 KB.
- Rareza (`common`/`rare`/`epic`/`legendary`) → mayor detalle/brillo, pero **mismo tamaño**.
- Las **apariencias** (30) se muestran con el héroe (Sección 8.2); para ellas se entrega **`look_<id>.png`: 768 × 768** (ver 8.2).

| Categoría | Cantidad | Ids exactos (`item_<id>.png`) |
|---|---|---|
| Armas | 24 | `wp_warrior_axe`, `wp_warrior_gold`, `wp_warrior_night`, `wp_mage_wand`, `wp_mage_ice`, `wp_mage_ember`, `wp_assassin_sword`, `wp_assassin_ice`, `wp_assassin_gold`, `wp_archer_xbow`, `wp_archer_gold`, `wp_archer_ice`, `wp_barbarian_greatsword`, `wp_barbarian_axe_dark`, `wp_barbarian_axe_gold`, `wp_rogue_sword`, `wp_rogue_jade`, `wp_rogue_gold`, `wp_warrior_mastery`, `wp_mage_mastery`, `wp_assassin_mastery`, `wp_archer_mastery`, `wp_barbarian_mastery`, `wp_rogue_mastery` |
| Escudos y libros (mano izquierda) | 2 | `eq_warrior_round`, `eq_mage_book_open` |
| Capas | 16 | `eq_warrior_cape_black`, `eq_warrior_cape_violet`, `eq_warrior_cape_gold`, `eq_mage_cape_ice`, `eq_mage_cape_white`, `eq_assassin_cape_black`, `eq_assassin_cape_crimson`, `eq_assassin_cape_white`, `eq_archer_cape_green`, `eq_archer_cape_black`, `eq_barbarian_cape_red`, `eq_barbarian_cape_black`, `eq_barbarian_cape_gold`, `eq_rogue_cape_sand`, `eq_rogue_cape_violet`, `eq_rogue_cape_black` |
| Espalda (aljaba) | 1 | `eq_archer_quiver_dark` |
| Efectos de aro | 3 | `cs_rg_frost`, `cs_rg_thorns`, `cs_rg_sun` |
| Celebraciones | 3 | `cs_fx_confetti`, `cs_fx_fireworks`, `cs_fx_gold` |
| Avatares de tienda | 4 | `cs_av_gem`, `cs_av_tower`, `cs_av_bolt`, `cs_av_trophy` |
| Marcos de tienda | 4 | `cs_fr_rose`, `cs_fr_emerald`, `cs_fr_obsidian`, `cs_fr_sun` |

Los **títulos** (5 de tienda, 17 en total) son sólo texto: no necesitan arte.

### 5.2 Armas y equipo EN COMBATE (capas sobre el personaje) — **FASE 3, riesgo alto**

En combate el arma/escudo/capa/aljaba es una **capa** que se dibuja encima del cuerpo, con sus mismos cuadros (8 direcciones × cuadros de cada animación) y el mismo anclaje, para que acompañe cada movimiento. Hoy las capas existentes son:

| Clase | Capas actuales (`assets/sprites/<clase>/layers/<capa>/`) |
|---|---|
| Guerrero (`warrior`) | cape.red, main.axe, main.sword, off.badge, off.round |
| Mago (`mage`) | cape.violet, main.staff, main.wand, off.book, off.book_open |
| Asesino (`assassin`) | cape.dusk, main.dagger, main.sword, off.dagger |
| Arquero (`archer`) | back.quiver, cape.azure, main.bow, main.xbow |
| Bárbaro (`barbarian`) | cape.warlord, main.axe2, main.sword2 |
| Pícaro (`rogue`) | cape.moss, main.dagger, main.sword, off.bomb |

Requisitos si se desea reemplazar/agregar capas (mismas reglas que la Sección 8.3): cada capa se entrega **con los mismos cuadros, celda y ancla que el personaje**, sólo el objeto (alfa), de modo que `cuerpo + capa` coincida píxel a píxel con el cuerpo. **Recomendación:** para armas y equipo mantener el pipeline 3D actual y que ChatGPT entregue el arte de la Sección 5.1 más una hoja de modelo (vistas frontal/lateral/trasera 1024×1024) de cada arma para que yo las modele/texture; generar 8 direcciones × decenas de cuadros coherentes con IA de imagen es inviable sin deriva.

---

## 6. Íconos de habilidades

- **Medida exacta: 128 × 128 px, PNG-32.** Master recomendado 256×256 (entregar ambos si se puede: `ab_<id>.png` 128 y `ab_<id>@2x.png` 256).
- **Opacos a sangre completa** (la ilustración llena todo el cuadrado). El juego les aplica el marco redondeado, el color de la clase, el borde dorado, la sombra de recarga y la tecla; **no dibujar marco, número, tecla ni degradé de recarga**.
- Se muestran entre **44 y 62 px** (barra de combate: 62), por lo que el motivo debe leerse a 44 px: **un solo símbolo grande y central** (≈ 70 % del cuadrado), alto contraste, fondo simple con gradiente del color de la clase (zona segura: 104×104 centrales).
- Color base por clase: Guerrero rojo/acero, Mago violeta/arcano, Asesino azul oscuro/carmesí, Arquero verde/bosque, Bárbaro naranja/hierro, Pícaro verde veneno/arena. Esquiva: color neutro gris-azulado, igual para todas las clases.
- Archivo: `ab_<id>.png`. Peso máx.: 12 KB (128 px).

Total: **37 íconos únicos** (la esquiva `dodge` es compartida; se usa en las 6 clases).

| Clase | Ranura → id del ícono (nombre en español) |
|---|---|
| Guerrero | basic → `cut` (Corte) · a1 → `power` (Golpe poderoso) · a2 → `charge` (Carga) · a3 → `stun` (Impacto aturdidor) · a4 → `guard` (Defensa de acero) · ult → `fury` (Furia del campeón) · dodge → `dodge` (Esquiva) |
| Mago | basic → `missile` (Proyectil arcano) · a1 → `fireball` (Bola de fuego) · a2 → `blink` (Teletransportación) · a3 → `nova` (Nova de hielo) · a4 → `barrier` (Barrera arcana) · ult → `storm` (Tormenta elemental) |
| Asesino | basic → `twin` (Corte doble) · a1 → `lethal` (Puñalada letal) · a2 → `shadowstep` (Paso sombrío) · a3 → `cripple` (Golpe incapacitante) · a4 → `evasion` (Evasión) · ult → `dance` (Danza de las sombras) |
| Arquero | basic → `shot` (Disparo de flecha) · a1 → `pierce` (Flecha perforante) · a2 → `leap` (Salto evasivo) · a3 → `snare` (Flecha inmovilizadora) · a4 → `curtain` (Cortina de humo) · ult → `rain` (Lluvia de flechas) |
| Bárbaro | basic → `axe` (Hachazo) · a1 → `devastate` (Golpe devastador) · a2 → `warleap` (Salto de guerra) · a3 → `roar` (Rugido intimidante) · a4 → `resist` (Resistencia salvaje) · ult → `frenzy` (Frenesí berserker) |
| Pícaro | basic → `venom` (Corte envenenado) · a1 → `toxic` (Daga tóxica) · a2 → `retreat` (Retirada astuta) · a3 → `trap` (Trampa debilitante) · a4 → `bomb` (Bomba de humo) · ult → `ambush` (Emboscada mortal) |

Ranuras: `basic` ataque básico, `a1`–`a4` habilidades, `ult` definitiva, `dodge` esquiva.

---

## 7. Insignias de clasificación y avatares de perfil

### 7.1 Insignias de rango

- **Medida exacta: 512 × 512 px, PNG-32 con alfa**, y la versión de juego **256 × 256** (`rank_<id>.png`, `rank_<id>@2x.png` = 512). Se muestran entre **50 y 220 px**: debe verse bien en miniatura (silueta clara).
- Emblema **frontal, simétrico, centrado**, ocupando ≈ 92 % del lienzo, sin sombra de suelo, sin texto ni números, sin la «división» (los puntos I–III los dibuja el juego **debajo** de la insignia).
- Progresión visual de menos a más: cada rango más ornamentado y brillante que el anterior, con material y color propios.

| id | Puntos desde | Color guía | Material / diseño sugerido |
|---|---|---|---|
| `bronze` | 0 | Bronce cobrizo `#b87333` | escudo sencillo con una espada |
| `silver` | 500 | Plata `#c4ccd6` | escudo con alas pequeñas |
| `gold` | 1000 | Oro `#f2c24a` | escudo con corona y laureles |
| `platinum` | 1500 | Platino/turquesa `#6fe0d0` | escudo con alas amplias y gemas |
| `diamond` | 2000 | Diamante azul `#74b8ff` | cristal facetado con halo |
| `master` | 2500 | Violeta `#c07aff` | emblema arcano con aro de runas (sin divisiones) |
| `legend` | 3000 | Rojo fuego `#ff5a3a` | corona/llama alada, máxima ornamentación (sin divisiones) |

Peso máx.: 40 KB (256 px). Archivos: `rank_bronze.png`, `rank_silver.png`, `rank_gold.png`, `rank_platinum.png`, `rank_diamond.png`, `rank_master.png`, `rank_legend.png`. Opcional: `rank_unranked.png` (sin clasificar).

### 7.2 Avatares y marcos de perfil

- **Avatares** (16 cosméticos: `av_warrior av_mage av_assassin av_archer av_barbarian av_rogue av_sword av_shield av_crown av_skull av_flame av_laurel av_gem av_tower av_bolt av_trophy`): **256 × 256 opacos**, motivo central sobre fondo plano de color; el juego recorta en hexágono/círculo, así que **no dibujar nada en las esquinas**. Los 6 de clase = retratos (ver 8.1).
- **Marcos** (11: `fr_plain fr_bronze fr_silver fr_gold fr_arcane fr_thorn fr_legend fr_rose fr_emerald fr_obsidian fr_sun`): **320 × 320 con alfa**, anillo ornamental con **centro transparente** de 256 px de diámetro (el avatar queda dentro). Vista frontal, sin texto.
- **Insignias de logro** (`bd_first bd_ranked bd_flawless bd_scholar bd_all`): **128 × 128 con alfa**, medalla frontal.
- **Logros** (38): opcional, un ícono **128 × 128 opaco** por logro (`ach_<id>.png`); si no se entregan se mantienen los glifos actuales.

---

## 8. Personajes y animaciones

### 8.1 Retratos — **FASE 1**

- Uno por clase + muñeco: `portrait_<clase>.png` (**384 × 384 px, opaco**), busto (cabeza y hombros), mirando 3/4 a cámara, luz arriba-izquierda, fondo de color suave de la clase; **sin nada en las esquinas** (el juego recorta un hexágono). Se muestra entre 48 y 134 px. Peso máx.: 40 KB.
- Clases: `warrior`, `mage`, `assassin`, `archer`, `barbarian`, `rogue`, `dummy` (muñeco de entrenamiento de paja/madera).

### 8.2 Héroes de lobby y vista previa — **FASE 1**

- Cuerpo completo, **pose idle de «presentación»**, mirando 3/4 hacia la derecha-frente, **768 × 768 px, PNG-32 con alfa**. Pies centrados horizontalmente a **y = 720**; altura total del personaje **700 px** (cabeza ≈ y 20). Sin suelo ni sombra.
- Se escala por código: en el lobby a 350 px de alto, en Luchadores a 430 px (con 2× de densidad de píxeles la imagen sigue nítida). Peso máx.: 90 KB.
- Archivos: `hero_<clase>.png` (6 clásicos). Las **apariencias** (24 no clásicas, mismo formato 768×768) como `look_<id>.png`: `look_warrior_royal`, `look_warrior_dark`, `look_warrior_golden`, `look_mage_glacial`, `look_mage_pyro`, `look_mage_archmage`, `look_assassin_night`, `look_assassin_crimson`, `look_assassin_spectral`, `look_archer_ranger`, `look_archer_winter`, `look_archer_imperial`, `look_barbarian_north`, `look_barbarian_iron`, `look_barbarian_warlord`, `look_rogue_desert`, `look_rogue_venom`, `look_rogue_trickster`, `look_warrior_champion`, `look_mage_champion`, `look_assassin_champion`, `look_archer_champion`, `look_barbarian_champion`, `look_rogue_champion`.
- El aspecto debe ser el del personaje del combate (mismo diseño, colores de clase, mismo equipo) para que el jugador lo reconozca en la arena.

### 8.3 Animaciones de combate (atlas de cuadros) — **FASE 3, riesgo alto**

**Cómo funciona hoy:** cada clase tiene un atlas generado desde un modelo 3D (KayKit, CC0) con **8 direcciones** (`N, NE, E, SE, S, SW, W, NW`) × cuadros de cada animación, más capas (arma, capa, mochila). La simulación manda: la animación sólo se adapta a ella (golpe en el cuadro `hitFrame`).

**Medidas de referencia actuales (para mantener la compatibilidad):** celda de **224 × 224**, escala de juego **0.75**, ancla (pies) en **(112, 192.6)**, personaje ≈ **106 px de alto en la celda** (≈ 80 px en pantalla), radio de colisión 20 px. Atlas actuales: 2048 px de ancho (2 páginas para Guerrero y Mago).

**Especificación para reemplazar por arte nuevo (si se decide):**

| Parámetro | Valor |
|---|---|
| Formato de entrega | **Un PNG por cuadro**, celda fija **256 × 256 px**, PNG-32 con alfa, fondo transparente |
| Ancla (pies) | Punto fijo **(128, 214)** en todas las imágenes de una clase; el personaje **no se «mueve» dentro de la celda** salvo que la animación lo exija (salto, esquiva, carga) |
| Altura del personaje | **≈ 120 px** (de los pies a la coronilla) en pose neutra; escala de juego 0.67 → ≈ 80 px en pantalla |
| Direcciones | **8**: N, NE, E, SE, S, SW, W, NW (cámara casi cenital; «S» = mira hacia la parte inferior de la pantalla). Opción de ahorro: entregar sólo **S, SE, E, NE, N** y yo espejo para SW, W, NW (aceptable sólo si el personaje es casi simétrico: el arma en la mano derecha pasaría a la izquierda) |
| Luz | Fija en pantalla (arriba-izquierda), **no gira con el personaje** |
| Sombra / aro de equipo | **No dibujar**: el juego pone la sombra elíptica y el aro rojo/azul del equipo |
| Capas | Cuerpo **sin** arma/capa/aljaba y cada capa en su propio PNG con **idéntico cuadro, celda y ancla** (de modo que cuerpo + capas = personaje completo) |
| Nombre de archivo | `<clase>/<animacion>/<direccion>/<cuadro con 2 dígitos>.png`, ej. `warrior/idle/SE/03.png`; capas: `<clase>/layers/<capa>/<animacion>/<dir>/<NN>.png` |
| Duración | La tabla de abajo da los cuadros y la duración total (segundos); el reloj es del juego, no cambia la sim |

**Animaciones y cuadros por clase** (cantidad por dirección; el atlas total = suma × 8 direcciones):

| Clase | Animaciones (cuadros) | Cuadros por dirección | Total (×8) |
|---|---|---|---|
| Guerrero | idle 6, run 12, basic 8, heavy 9, charge 6, bash 8, guard 4, fury 12, dodge 6, hurt 4, stun 5, death 8, victory 8 | 96 | 768 |
| Mago | idle 6, run 12, basic 7, fireball 9, blink 5, nova 6, barrier 5, storm 9, dodge 6, hurt 4, stun 5, death 8, victory 8 | 90 | 720 |
| Asesino | idle 4, run 8, basic 6, stab 7, cripple 7, evade 5, dance 12, dodge 5, hurt 4, stun 5, death 7, victory 6 | 76 | 608 |
| Arquero | idle 5, run 8, basic 6, pierce 8, snare 6, leap 7, smoke 6, rain 9, dodge 5, hurt 4, stun 5, death 7, victory 6 | 82 | 656 |
| Bárbaro | idle 4, run 8, basic 7, devastate 9, leap 8, roar 6, guard 4, frenzy 7, dodge 5, hurt 4, stun 5, death 7, victory 6 | 80 | 640 |
| Pícaro | idle 4, run 8, basic 6, throw 6, retreat 5, trap 6, smoke 5, ambush 7, dodge 5, hurt 4, stun 5, death 7, victory 6 | 74 | 592 |

Anotaciones: `hitFrame` (cuadro del impacto) y duraciones salen de `assets/sprites/<clase>/manifest.json`; deben respetarse (p. ej. Guerrero `basic`: 8 cuadros, 0.78 s, impacto en el cuadro 2). `idle`, `run`, `guard`, `stun`, `victory` son bucles (el último cuadro enlaza con el primero). `dodge` dura 0.4 s; `hurt` 0.5 s; `death` 0.8 s (queda el último cuadro).

**Total a producir si se rehace todo:** 96+90+76+82+80+74 = **498 cuadros por dirección × 8 = 3 984 cuadros de cuerpo**, más las capas. Ver Sección 10 sobre cómo escalonarlo.

**Presupuesto de memoria:** el atlas empaquetado (recortado, sin celdas vacías) de una clase debe quedar ≤ **2 páginas de 2048×2048**; las 6 clases no están cargadas a la vez (sólo las dos del combate), así que ≈ 32 MB de texturas por combate como máximo.

### 8.4 Muñeco de entrenamiento

`dummy`: muñeco de paja/madera con poste y escudo de práctica; idle + hurt + death (rompe y se reconstruye). Mismas reglas que 8.3 (o un sprite estático de 256×256 con rotación leve por código).

---

## 9. Interfaz y efectos (opcionales, Fase 2)

| Recurso | Medida | Alfa | Descripción |
|---|---|---|---|
| Botón primario (normal/hover/presionado/deshabilitado) | 4 imágenes 9-slice de **320 × 96**, bordes de 32 px | Sí | Metal/bronce con inserción de gema; centro estirable; **sin texto** |
| Botón secundario | 4 imágenes 9-slice **256 × 80**, bordes de 28 px | Sí | Versión sobria |
| Panel / tarjeta | 9-slice **384 × 384**, bordes de 40 px | Sí | Cuero/piedra oscura con filete dorado; centro semitransparente |
| Marco de ranura de habilidad | **88 × 88** | Sí | Marco redondeado con ventana de 62×62; 3 variantes de color (clase) |
| Barra de vida / energía | 9-slice **320 × 32**, bordes de 12 px (+ relleno **256×16** en escala de grises para teñir) | Sí | Fondo metálico + relleno |
| Cabecera superior (billetera) | **1720 × 96** con alfa | Sí | Franja decorativa; sin texto |
| Monedas / gemas | 96 × 96 c/u (`ico_coin.png`, `ico_gem.png`) | Sí | Moneda de arena y gema; también versión 32×32 legible |
| Glifos de interfaz (29: `sword shield crown skull flame star laurel bow staff dagger axe bolt eye heart medal trophy fist arrowUp boot scroll gem tower masks coin lock check user gear chart book`) | **64 × 64** monocromáticos (blanco sobre alfa) | Sí | El juego los tiñe de cualquier color; trazo ≥ 4 px |
| Ícono de aplicación / splash (PWA) | 1024×1024 y 2732×2732 | Opaco | Ya existen en `assets-pwa/`; sólo si se rediseña la marca |
| Proyectiles y efectos de habilidad | `fx_arrow` 46×12, `fx_dagger` 30×12, `fx_ice` 20×34, `fx_fireball` 128×128, `fx_ring` 256×256, `fx_crescent` 220×220 | Sí | Escala de grises o color, se mezclan en ADD; **ejes: proyectiles apuntando a la derecha (+x)** |

---

## 10. Fases y prioridad (recomendación)

| Fase | Contenido | Factibilidad con IA de imagen | Impacto visual | Peso aprox. |
|---|---|---|---|---|
| **1** | Fondos de pantalla (Sec. 2), insignias de rango (7.1), íconos de habilidad (Sec. 6), retratos (8.1), héroes de lobby y looks (8.2), arte de ítems (5.1) | **Alta** | **Muy alto** (es lo que el jugador ve en los menús) | ≈ 4 MB |
| **2** | Arenas por capas (Sec. 3), columnas y decorados (Sec. 4), UI 9-slice y marcos (Sec. 9, 7.2) | **Media** (requiere precisión de encaje con la geometría) | Alto | ≈ 3 MB |
| **3** | Atlas de personajes y armas en combate (8.3 y 5.2) | **Baja** (miles de cuadros coherentes) | Alto pero costoso | Variable |

**Sugerencia práctica para la Fase 3:** mantener el pipeline 3D actual y mejorar la calidad con **texturas/retextura y una hoja de modelo** por clase entregadas por ChatGPT (frontal/3-4/lateral/trasera, 1024×1024 c/u, fondo liso) en lugar de 3 984 cuadros. Si igual se prefiere el arte 2D, empezar por **un solo personaje (Guerrero)** como prueba piloto de calidad y coherencia entre cuadros.

---

## 11. Integración en el juego (qué haré yo al recibirlos)

| Tipo | Carpeta de destino | Carga en Phaser | Notas |
|---|---|---|---|
| Fondos | `assets/ui/bg/` | `scene.load.image` bajo demanda por pantalla (`bg_*`); `setOrigin(0.5)` en (640,360) con `setScrollFactor(0)`; se **descarga** al salir de la escena | Se sustituye `hall`, `hall_armory`, `hall_dim` de `art.ts`; si falta un archivo se usa el procedural actual (red de seguridad) |
| Arenas | `assets/arenas/<a>/` | Capas como imágenes por `depth = y`; columnas con `setOrigin(anclaX/ancho, anclaY/alto)` | La física no cambia; se verifica con `tests/browser/*.py` |
| Íconos | `assets/ui/abilities/` | Atlas único `icons.webp` (≤ 512×512 por 37 íconos de 128 → atlas 1024×512) con `load.atlas` | Claves `icon_<id>` actuales |
| Insignias | `assets/ui/ranks/` | Atlas `ranks.webp`; clave `rank_<id>`; los puntos de división los dibuja `rankBadge()` | |
| Retratos y héroes | `assets/ui/portraits/`, `assets/heroes/` | Claves `port_<clase>` y `hero_<clase>`; el recorte hexagonal lo hace `portraits.ts` | |
| Ítems | `assets/shop/` | Atlas por categoría; clave `item_<id>`; sustituye a `lookArt.ts` si existe | |
| Personajes | `assets/sprites/<clase>/` | Empaqueto los cuadros en atlas WebP con `tools/sprites/` y regenero `manifest.json` (anchor, escala, `hitFrame`) | **Sólo si se aprueba** (regla 3: no se regeneran sprites sin pedido explícito) |
| Build | `scripts/build.cjs` | Los PNG se convierten a WebP (q 82–90) y se incrustan en base64 en `dist/index.html`, o como archivos con `?v=hash` en la PWA | Meta de peso: +10–15 % |

Pruebas que se ejecutan tras integrar: `tsc`, 321 unitarias, `keyboard`, `touch`, `meta`, `shop`, `sprites`, `roster`, `extremes`, `pwa`, capturas comparativas en `docs/screenshots_v0.10/` (antes/después). Se informa lo que no se pudo verificar (GPU/teléfono real/audio).

---

## 12. Lista de aceptación (por cada archivo)

1. Medidas **exactas** a las de la tabla (se comprueba por script).
2. PNG-32 sRGB; los recursos «con alfa» tienen alfa real y borde limpio (sin halo).
3. Sin texto, logos, marcas de agua, UI horneada ni elementos de terceros.
4. Luz arriba-izquierda y paleta coherente con el resto del conjunto.
5. Nombre y carpeta según el patrón; `LEEME.txt` con la lista y cualquier desvío.
6. Piezas con ancla: ancla indicada o regla de ancla respetada; huellas de columnas = radio de colisión.
7. Peso dentro del máximo indicado.
8. Probado a tamaño de uso (44 px íconos, 50 px insignias, 80 px personaje): legible.

## 13. Resumen de cantidades

| Sección | Piezas |
|---|---|
| Fondos de pantalla | 11 (+2 opcionales) |
| Arenas (3 × 5 capas) | 15 |
| Decorados y obstáculos | ≈ 20 |
| Arte de ítems | 62 (armas, equipo, efectos, celebraciones, avatares, marcos de tienda) |
| Apariencias (héroe por look) | 24 |
| Íconos de habilidad | 37 |
| Insignias de rango | 7 (+1) |
| Retratos | 7 |
| Héroes de lobby | 6 |
| Avatares / marcos / medallas | 16 / 11 / 5 |
| UI (Fase 2) | ≈ 40 |
| Cuadros de personaje (Fase 3) | 3 984 (+ capas) |
