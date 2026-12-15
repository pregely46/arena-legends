# Android con Capacitor — v0.5

**Estado honesto:** el proyecto Android (`android/`) está **generado y versionado**, pero **no se pudo compilar un APK en este entorno**: faltan el SDK de Android (`dl.google.com` está bloqueado por la red de la sesión). Por eso **no hay APK**; el resto de la cadena (Capacitor 7, JDK y Gradle presentes) queda lista para que se compile en una máquina con Android Studio. No se publicó nada ni se compró nada.

## Qué quedó listo
- `capacitor.config.json` (appId `com.example.arenalegends` — **cambiarlo antes de publicar**), `webDir: dist-web`.
- `android/`: proyecto Gradle de Capacitor con **orientación horizontal por sensor** (`sensorLandscape`), **pantalla completa inmersiva**, pantalla siempre encendida durante el uso (`MainActivity.java`).
- `scripts/android-prepare.cjs`: compila el juego y copia el HTML único a `dist-web/`.
- El juego ya cubre lo que pide móvil: controles táctiles multitáctiles (joystick + botones por clase), encuadre horizontal adaptable, pausa automática al minimizar o perder foco (`visibilitychange` + `BLUR`), guardado local (`localStorage`), funcionamiento sin conexión, simulación a paso fijo independiente de los FPS, carga de atlas **a demanda** con tope de 2 luchadores no residentes en memoria.

## Compilar un APK de prueba (en tu computadora)
Requisitos: JDK 17+, Android Studio (o SDK con `platform-tools`, `platforms;android-35`, `build-tools`), `ANDROID_HOME` definido.
```bash
npm ci
node scripts/android-prepare.cjs
npx cap sync android
cd android && ./gradlew assembleDebug
# APK: android/app/build/outputs/apk/debug/app-debug.apk
```
O `npx cap open android` y probar en un teléfono real desde Android Studio.

## Pendientes antes de cualquier publicación (medir en dispositivo real)
- **Memoria de texturas:** residentes Guerrero + Mago ≈64 MB; cada luchador nuevo ≈16–20 MB (hasta 2 a la vez) → pico ≈100 MB. En móviles modestos conviene rehornear con `--scale 0.5` (docs/SPRITE_PIPELINE.md). **No medido en un teléfono.**
- **Tamaño:** el HTML pesa ≈18 MB (atlas en base64 de los seis luchadores). Con Capacitor conviene servir los WebP como archivos sueltos (≈11 MB totales) y evitar la decodificación de base64.
- **FPS y latencia táctil reales**, zonas seguras (notch), gestos del sistema en los bordes: sin medir (no hay GPU ni teléfono aquí).
- **Identidad:** cambiar `appId`, iconos y pantalla de arranque (hoy los de Capacitor por defecto), firmar con un keystore propio (nunca al repositorio: `.gitignore` ya excluye `*.keystore`/`*.jks`).
- Costo de publicación: cuenta de desarrollador de Google Play (pago único; verificar el monto vigente), política de privacidad y ficha de la tienda. **Requiere autorización explícita; no se hizo.**
- Licencias: ver ASSET_LICENSES.md. Sin publicidad, sin compras dentro de la app, sin azar con premios.
- Nota de seguridad de herramientas: `npm audit` marca avisos en `tar` (dependencia transitiva de `@capacitor/cli`, sólo se ejecuta en la máquina de desarrollo y no viaja en el juego).
