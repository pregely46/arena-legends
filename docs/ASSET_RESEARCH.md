# Investigación de recursos de arte (v0.3)

Fecha: 2026-12-14. Todo lo de abajo se leyó en las páginas oficiales de cada autor; las licencias se citan de esas páginas, no de memoria. **Ningún recurso de terceros está incluido en v0.3**: el entorno no pudo descargar ninguno de los paquetes adecuados (ver "Qué se intentó").

## Recomendación

**1ª opción: Tiny Swords (Pixel Frog)** — https://pixelfrog-assets.itch.io/tiny-swords
- Es el único conjunto coherente encontrado que reúne unidades medievales animadas, escenario (terreno, edificios, decoración), efectos (polvo, fuego, explosión, salpicadura) e interfaz (banderas, cintas, barras, botones, iconos).
- Pack gratuito: unidades humanas, terreno, recursos, UI. Pack de enemigos: de pago (≥ 15 USD), no necesario para este juego.
- 5 colores de equipo (azul, rojo, púrpura, amarillo, negro). Cuadrícula de 64 px, 10 fps. Archivos fuente Aseprite incluidos.
- Licencia (resumen de la página): uso personal y comercial permitido, modificable, sin obligación de acreditar. **"No redistribuir, revender ni reempaquetar los assets, aunque estén modificados"** y no usarlos para entrenar IA.
- **Advertencia legal:** nuestro entregable es un HTML único que incorpora las imágenes. Eso es un uso en un juego comercial (permitido), pero quien extraiga el HTML obtiene las hojas; la cláusula "no reempaquetar" podría interpretarse en contra. Antes de publicar en Google Play conviene escribirle al autor (Pixel Frog, desde la página de itch) y guardar su respuesta.
- Lo que la página NO dice y habrá que comprobar con los archivos en mano: lista exacta de unidades del pack gratuito, animaciones disponibles por unidad (reposo/carrera/ataque/hechizo) y si hay un personaje que sirva de Mago (hay un Monje, que es el candidato más cercano).
- Es de vista lateral/top-down estilizada (chibi 64 px), no isométrica 8 direcciones: la skin de sprites espeja a izquierda/derecha.

**2ª opción (para complementar): Ninja Adventure (pixel-boy), CC0** — https://pixel-boy.itch.io/ninja-adventure-asset-pack
- Licencia CC0 (dominio público): comercial sin restricciones y sin riesgo de redistribución. Incluye arte, animaciones, fuentes, efectos de sonido y música, todo CC0 según la página.
- Tema ninja/samurái, personajes de 16 px, 4 direcciones. No es "medieval europeo". El repositorio oficial de GitHub (https://github.com/pixel-boy/NinjaAdventure) es sólo un demo con 4 personajes y sin licencia incluida en el repositorio; el pack completo hay que bajarlo de itch.
- Sirve sobre todo por los efectos de sonido, la música y los iconos, no como Guerrero/Mago.

**Kenney (CC0)** — Tiny Dungeon https://kenney.nl/assets/tiny-dungeon y Roguelike Characters https://kenney.nl/assets/roguelike-characters
- CC0, comercial libre. 16×16, **estáticos (sin animaciones)**. Útiles para iconos y decorados, no para los combatientes.

## Descartados / sin confirmar
- Quaternius y Poly Pizza (3D): bloqueados por la red del entorno y además requerirían volver al 3D.
- LPC (Liberated Pixel Cup): licencias CC-BY-SA/GPL con obligación de compartir igual; riesgosas para un juego comercial cerrado.
- Packs de itch encontrados con licencia no verificada (p. ej. "FREE TopDown 8-directional Knight", "Heroes & Classes"): no se usan hasta leer su licencia completa en el archivo descargado.

## Qué se intentó desde este entorno
- GitHub sí es accesible: se clonó el repositorio de Ninja Adventure (resultado arriba: sólo demo).
- itch.io entrega las descargas tras un clic en el navegador del usuario; no es posible bajar el ZIP desde el servidor de desarrollo.

## Qué necesito que hagas
1. Entrá a https://pixelfrog-assets.itch.io/tiny-swords y hacé clic en "Download Now" → "No thanks, just take me to the downloads" → **Tiny Swords (Free Pack).zip** (1,5 MB).
2. (Recomendado, no bloqueante) Escribile al autor preguntando si se puede incluir los sprites dentro de un juego publicado en Google Play distribuido como HTML/APK.
3. Adjuntame el ZIP en el chat. Con él armo el manifiesto, verifico visualmente que se vea mejor que el dibujo procedural y recién ahí cambio el valor por defecto. Hasta entonces, el sistema procedural sigue siendo el predeterminado.

## Cómo se conecta (ya implementado)
Ver `assets/README.md`. El combate no cambia: sólo `src/game/skin.ts` conoce los paquetes.
