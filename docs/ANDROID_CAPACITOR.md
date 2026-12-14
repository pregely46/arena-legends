# Preparación para Google Play (Capacitor) — v0.4

**Qué está hecho:** el juego es un único HTML sin servidor, sin anuncios, sin compras ni servicios externos, que funciona sin conexión y guarda todo en `localStorage`. Encuadre horizontal adaptable (1280–1720 × 720 lógicos, hasta ≈2,4:1), controles táctiles multitáctiles, pausa automática al perder foco o minimizar (`visibilitychange` + `BLUR`), la simulación es independiente de los FPS (paso fijo 1/60 s).

**Qué NO está hecho:** no se creó el proyecto Capacitor, no se compiló ningún APK/AAB, no se configuró ninguna cuenta de desarrollador y no se publicó nada. Todo lo de abajo es una guía.

## Pasos (en la computadora del usuario)
```
npm install @capacitor/core @capacitor/cli @capacitor/android
npx cap init "ARENA LEGENDS" com.example.arenalegends --web-dir=dist-web
node scripts/build.cjs && mkdir -p dist-web && cp dist/index.html dist-web/index.html
npx cap add android && npx cap sync
npx cap open android      # Android Studio: probar en un teléfono real
```
Muestra de `capacitor.config.json`:
```json
{ "appId": "com.example.arenalegends", "appName": "ARENA LEGENDS", "webDir": "dist-web",
  "android": { "allowMixedContent": false }, "server": { "androidScheme": "https" } }
```
En `AndroidManifest.xml`: `android:screenOrientation="sensorLandscape"`; pantalla completa inmersiva (ocultar barras) para usar toda la pantalla.

## Pendientes antes de publicar (medir en dispositivo real)
- **Memoria de texturas:** ≈64 MB para los dos personajes con `--scale 0.75` (ver docs/SPRITE_PIPELINE.md); en móviles modestos conviene `--scale 0.5` (≈28 MB).
- **Tamaño:** el HTML pesa ≈8 MB (los atlas van en base64). En Capacitor conviene servir los WebP como archivos sueltos (≈5 MB en total).
- **FPS y latencia táctil reales**, zonas seguras (notch), gestos del sistema en los bordes, teclado virtual.
- Costo de publicación: cuenta de desarrollador de Google Play (pago único de USD 25 al momento de redactar esto; verificar), política de privacidad y ficha de la tienda.
- Licencias: ver ASSET_LICENSES.md (KayKit CC0, Phaser MIT). No hay publicidad ni compras dentro de la app, ni mecánicas de azar con premios.
