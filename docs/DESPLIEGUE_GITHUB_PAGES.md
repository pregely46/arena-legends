# Despliegue en GitHub Pages (jugar desde iPhone/Safari)

**URL final:** https://pregely46.github.io/arena-legends/ (activa sólo después del paso manual de abajo).

## Por qué el HTML "se queda en CARGANDO" en el iPhone
El juego es un único HTML de ≈25,4 MB (v0.5.2, con audio) con los sprites en base64 y todo el JavaScript en línea. En un iPhone **no** se puede jugar bien abriéndolo como archivo: la vista previa de Archivos / "Abrir con…" / visores de apps no ejecutan JavaScript (queda el texto estático "CARGANDO…"), y Safari no abre archivos locales de forma fiable. Por HTTPS desde un sitio web funciona como cualquier página. (No se pudo reproducir el fallo en un iPhone real; ver "Verificación".)

## Activación (una sola vez, manual)
La API de Pages no está permitida desde el entorno de Claude Code, así que lo activás vos:
1. Entrá a https://github.com/pregely46/arena-legends/settings/pages
2. **Build and deployment → Source:** `Deploy from a branch`.
3. **Branch:** `claude/arena-legends-pages` · carpeta `/ (root)` → **Save**.
4. Esperá ≈1–2 min (pestaña **Actions** → "pages build and deployment" en verde). Abrí https://pregely46.github.io/arena-legends/ en Safari.

## Cómo se genera la rama de Pages
```bash
scripts/deploy-pages.sh                       # compila producción y commitea index.html en la rama claude/arena-legends-pages (no sube)
git push -u origin claude/arena-legends-pages
```
La rama sólo contiene `index.html`, `.nojekyll` y un README. Para actualizar: volvé a ejecutar el script y hacé push (la rama crece ≈18 MB por despliegue; no se reescribe historia).

## Cómo jugar en el iPhone
- Abrí la URL en **Safari** y poné el teléfono **en horizontal** (el juego es horizontal; en vertical se ve pequeño con bandas negras).
- Tocá una vez en cualquier parte para habilitar el sonido (iOS lo exige). Si no oís nada, revisá el interruptor de silencio del iPhone (silencia el audio web) y el volumen.
- Opcional: Compartir → **Añadir a pantalla de inicio** para abrirlo sin la barra de Safari.
- Controles: joystick flotante en la mitad izquierda, botones de habilidades a la derecha; funciona multitáctil (verificado sólo con toques simulados).
- El primer arranque descarga/decodifica ≈25,4 MB: en datos móviles puede tardar unos segundos. Si algo falla al iniciar, ahora la pantalla muestra el mensaje de error en lugar de quedarse en "CARGANDO…".

## Verificación (qué se probó y qué no)
- **WebKit** (el motor de Safari; versión de Linux de Playwright, perfil iPhone 14 horizontal, vía HTTP y vía `file://`): arranca y llega al menú; toque real sobre JUGAR abre la selección; el joystick (arrastre) mueve al personaje; botón de ataque (pulsación de 120 ms) dispara; el canvas ocupa la pantalla; sin errores de JavaScript salvo "Failed to start the audio device" (no hay dispositivo de audio en el entorno). `tests/browser/webkit_ios.py`: 7/7.
- **Chromium** (CDP, multitáctil): touch 45/45, keyboard 30/30 sobre la compilación final.
- **NO verificado:** iPhone real (rendimiento, memoria, FPS, tamaño de los dedos, notch, gestos de borde), versión concreta de iOS, audio en iOS, multitáctil real en WebKit (Playwright-WebKit no permite `TouchEvent` sintéticos), el modo "pantalla de inicio".
- Riesgo conocido en móviles de poca memoria: ≈64 MB de texturas residentes + decodificación de 4 atlas al arrancar (ver `KNOWN_ISSUES.md`).

## Cambios mínimos hechos para iOS (sin tocar estética ni jugabilidad)
- `scripts/build.cjs`: metas de app web (`apple-mobile-web-app-capable`, `theme-color`), `100dvh` (la barra de Safari no recorta el juego), `touch-action:none`, sin selección/menú de pulsación larga/zoom por toque, mensaje de error visible en el arranque, aviso `noscript` y aviso tras 30 s de carga.
- `src/main.ts`: el audio se desbloquea con el primer `touchend`/`click`/`keydown` (iOS no lo permite en `pointerdown`).

## Copia de prueba v0.8 en `/beta/` (sin tocar la versión pública)
La rama de Pages sirve su raíz tal cual, así que una subcarpeta convive con el `index.html` de la raíz:
```bash
scripts/deploy-pages-beta.sh                  # compila y commitea SÓLO beta/index.html (+ README) en claude/arena-legends-pages; aborta si tocara algo fuera de beta/
git push origin claude/arena-legends-pages
```
Resultado: https://pregely46.github.io/arena-legends/beta/ (la raíz sigue igual). Mismo origen (`https://pregely46.github.io`), por lo que `ALLOWED_ORIGINS` de Render ya la admite. Para probar con dos clientes: dos navegadores distintos (o uno normal y uno privado), cada uno con `?profile=nombre` para no compartir datos locales con la versión de la raíz (comparten el mismo `localStorage` de origen). Restaurar la versión anterior de la rama: `claude/arena-legends-pages-backup-v0.7` (apunta al estado v0.7, commit `78c900b`).
