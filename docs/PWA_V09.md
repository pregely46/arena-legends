# ARENA LEGENDS v0.9 — PWA instalable (Android, iPhone) y base para Capacitor

**Costo: USD 0.** Todo corre en GitHub Pages (gratis) con el mismo servidor de partidas de Render y Supabase de la v0.8. No se contrató nada.

## Qué es y cómo se usa
- **Enlace para compartir (copia de prueba):** `https://pregely46.github.io/arena-legends/beta/`
  La raíz (`…/arena-legends/`) sigue siendo la versión estable v0.7: **no se tocó**. Pasar la PWA a la raíz es una decisión del dueño (ver «Publicar en la raíz»).
- **Android (Chrome):** abrir el enlace → aparece el aviso del juego «INSTALAR» (o menú ⋮ → «Instalar aplicación»). Queda un ícono en el cajón de apps, abre a **pantalla completa** y en horizontal.
- **iPhone/iPad (Safari):** abrir el enlace → **Compartir → Añadir a pantalla de inicio**. El juego muestra esa pista una vez (se puede cerrar y no vuelve en 7 días). En iOS **sólo Safari** instala PWAs con esta opción (Chrome para iOS la ofrece desde iOS 16.4 por su menú Compartir).
- **PC (Chrome/Edge):** ícono de instalar en la barra de direcciones.
- Todo lo existente se conserva: seis luchadores, tienda, perfil, rangos, idiomas, modo online (mismo servidor), cuentas.

## Qué se agregó
| Pedido | Solución |
|---|---|
| Ícono profesional | `assets-pwa/icon.svg` (diseño propio: espadas cruzadas + escudo dorado con «A», fondo arena oscura). `tools/pwa/make_assets.py` lo exporta a `icons/` (192/512 *any*, 512 *maskable*, 180 de iOS, favicons) y a los `mipmap` de Android (lanzador legado, redondo y primer plano adaptable). |
| Pantalla de inicio | 34 imágenes `apple-touch-startup-image` (17 tamaños de iPhone/iPad × vertical/horizontal, JPEG, 1,7 MB en total) con el mismo diseño; en Android la genera Chrome desde `background_color` + ícono del manifiesto; en la app Capacitor, `drawable*/splash.png` regenerados. |
| Pantalla completa | Manifiesto `display: fullscreen` (+ `display_override`), `orientation: landscape`, `viewport-fit=cover`, barra de estado translúcida en iOS, contenedor `#game` ajustado a `env(safe-area-inset-*)` (muesca/isla/barra de gestos), bloqueo horizontal al estar instalada (Android; iOS lo ignora), pantalla encendida durante el combate (Wake Lock). |
| Almacenamiento local | Service worker (`scripts/pwa/sw.template.js`): caché de la aplicación + caché de sprites. Tras la primera visita, el juego (menú, combate local, los seis luchadores) **funciona sin conexión**; el modo online sigue necesitando internet. Se pide al navegador almacenamiento persistente (`navigator.storage.persist()`). |
| Gestión de actualizaciones | Una versión nueva se descarga **en segundo plano** y queda en espera; el juego muestra «Hay una versión nueva — ACTUALIZAR / AHORA NO». **Nunca se ofrece ni se recarga durante un combate.** Si se abre la app y ya hay una versión descargada, se aplica sola en los primeros 8 s. Comprobación cada 30 min, al volver a la app y al recuperar conexión. Los sprites llevan `?v=<hash>`: una actualización de código **no vuelve a bajar los 17 MB** de sprites, sólo los archivos cambiados. |
| Optimización móvil | Compilación aparte `--pwa`: los sprites van **como archivos** (no en base64 dentro del HTML): `index.html` baja de 34 MB a ≈10 MB (código + audio), sin decodificar 23 MB de base64 al arrancar, y cada recurso se cachea por separado. Precarga en la instalación sólo del Guerrero y el Mago (≈4 MB); el resto en segundo plano (no con «ahorro de datos» ni 2G). |
| Capacitor | `scripts/android-prepare.cjs` ahora **reutiliza la compilación PWA** (ver más abajo). |

## Cómo está armado
- `npm run build:pwa` → `dist-pwa/`: `index.html`, `assets/sprites/**` (58 archivos), `manifest.webmanifest`, `sw.js` (generado con el `BUILD` y la lista de sprites con hash), `icons/`, `splash/`.
- `npm run build` sigue produciendo el **HTML de un solo archivo** (`dist/index.html`, doble clic, sin servidor): no registra service worker ni muestra avisos (`__PWA__ = false`). Todas las pruebas existentes siguen usándolo.
- `src/game/pwaCore.ts` (lógica pura, con pruebas unitarias): detección de plataforma, cuándo registrar el SW, qué aviso toca. `src/game/pwa.ts`: registro del SW, avisos (un `<div id="pwa-toast">` fuera del lienzo, no altera ninguna escena), instalación, Wake Lock. Textos: `src/i18n/ui/pwa.ts` (6 idiomas).
- **El audio sigue dentro del `index.html`** (la música de Pixabay sólo puede viajar dentro del HTML — ver `docs/AUDIO.md`); no se publica como archivos sueltos. Por eso cada actualización del código descarga ≈10 MB (HTML + audio), no 34.
- El service worker **no intercepta** nada de otros orígenes: el WebSocket del servidor de partidas y Supabase no pasan por él; `latencia.html` (misma carpeta) tampoco.
- Alcance limitado a la carpeta donde se publica: la copia en `beta/` no puede afectar a la raíz.

## Capacitor / Android (estructura lista, APK sin compilar)
```bash
npm ci
node scripts/android-prepare.cjs   # compila --pwa y deja dist-web/ (index.html + sprites + íconos; sin sw.js ni splash de iOS)
npx cap sync android
cd android && ./gradlew assembleDebug    # en una máquina con Android Studio/SDK
```
- **No se pudo compilar un APK aquí** (no hay SDK de Android). `npx cap sync android` sí se ejecutó y copió `dist-web/` (27,8 MB) a `android/app/src/main/assets/public` sin errores.
- En la app nativa el service worker **no se registra** (Capacitor ya trae los archivos); el resto del código es el mismo.
- Íconos del lanzador, ícono adaptable (fondo `#1D130A`) y pantallas de inicio de Android **ya son los de ARENA LEGENDS** (`tools/pwa/make_assets.py`).
- **Servidor de partidas y origen:** la app nativa corre en `https://localhost`. El servidor sólo acepta los orígenes de `ALLOWED_ORIGINS` (hoy `https://pregely46.github.io`). Para que el online funcione en la app nativa hay que **agregar `https://localhost` a `ALLOWED_ORIGINS` en las variables de entorno de Render** (acción del dueño; el control de origen **no se debilitó ni se tocó**). Sin eso, la app nativa juega offline/local pero el online rechazará la conexión.
- `appId` sigue siendo `com.example.arenalegends` (marcador): cambiarlo requiere cambiar también `applicationId`/`namespace` y el paquete de `MainActivity` en `android/` — hacerlo con Android Studio antes de cualquier publicación.
- **Google Play exige cuenta de desarrollador (pago). No se hizo ni se hará sin autorización explícita.** La PWA cubre «instalar gratis desde un enlace» sin tienda.

## Publicación (autorizada por el dueño el 2026-12-19)
- **Raíz (versión pública):** `https://pregely46.github.io/arena-legends/` = v0.9.0 (PWA). Se publica con `scripts/deploy-pages-root.sh` (solo con autorización expresa).
- **Respaldo de la v0.7:** `https://pregely46.github.io/arena-legends/v0.7/` (copia exacta, mismo hash `6c66893…`) y la rama `claude/arena-legends-pages-backup-v0.7`. El script se niega a publicar si la raíz no es esa v0.7 y no hay respaldo.
- **`beta/`:** sigue siendo el entorno para probar versiones futuras ANTES de pasarlas a la raíz (`scripts/deploy-pages-beta.sh`, instala con el nombre «ARENA LEGENDS β (prueba)» para distinguirla). Flujo: beta → prueba en celular → autorización → raíz.
- **Misma dirección, mismo origen:** raíz, `beta/` y `v0.7/` comparten `https://pregely46.github.io` → el servidor de partidas (`ALLOWED_ORIGINS=https://pregely46.github.io`) **no necesitó ningún cambio** y el progreso local (`localStorage`) de quien ya jugaba la v0.7 se conserva (comprobado: perfil, progreso, ajustes y tienda idénticos tras abrir la v0.9.0).
- **Service workers separados por ámbito:** raíz (`/arena-legends/`) y `beta/` (`/arena-legends/beta/`) tienen cada uno su `sw.js` y sus cachés (`arena:<ámbito>:…`); actualizar o borrar una no toca la otra; el respaldo `v0.7/` no pasa por el service worker de la raíz.
- **Reversa (si algo sale mal):** `scripts/rollback-pages-root.sh` deja la raíz en la v0.7 y publica un `sw.js` de reversa que, en los celulares que ya instalaron la v0.9, borra su caché, se da de baja y recarga (probado en `pwa_pages.py`). Dejar ese `sw.js` varias semanas. Alternativa manual: rama de respaldo.

## Límites y riesgos (honestos)
- **No hay celular real, GPU ni iPhone en este entorno.** Verificado en Chromium (escritorio y emulación de iPhone): manifiesto, íconos, SW, caché, sin conexión, actualización, avisos. **No verificado:** la instalación real en Android/iOS, el aspecto de la pantalla de inicio de iOS, el Wake Lock y el bloqueo de orientación en un teléfono, ni el rendimiento (FPS) en móviles.
- **iOS puede borrar los datos de un sitio sin uso durante ≈7 días** (política de Safari para sitios que no están instalados). Instalada en la pantalla de inicio, esa limpieza no aplica de la misma forma, pero el perfil y la tienda locales siguen en `localStorage`: **no son una copia de seguridad** (ya existe «copia de seguridad» en Ajustes).
- Primera visita: baja ≈10 MB (HTML + audio) + ≈4 MB de los dos luchadores residentes y luego ≈13 MB más en segundo plano (≈27 MB en total) — conviene Wi‑Fi.
- La PWA en `beta/` y la v0.7 de la raíz comparten el origen (`localStorage` común, como ya ocurría).
- Instalar la PWA no cambia la latencia online: sigue dependiendo de la distancia al servidor (ver `docs/MIGRACION_SAO_PAULO.md`).
