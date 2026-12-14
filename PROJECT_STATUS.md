# PROJECT_STATUS — ARENA LEGENDS v0.4

**Versión:** 0.4 (jugable, local, sin servidor, sin conexión). **Fecha:** 2026-12-14.

## Hecho y verificado con pruebas automáticas
- Personajes 3D→2D de 8 direcciones (Guerrero y Mago) integrados: 52 comprobaciones de sprites (mapeo de las 8 direcciones, orientación al quedar quieto, no correr de espaldas, cuadro de impacto sincronizado en 7 habilidades, interrupciones por aturdimiento, muerte, ancla de pies, retratos).
- Teclado 30/30, casos extremos 24/24, máscara de skins 11/11, clasificatoria 23/23, táctil 45/45 (incluye joystick en el borde, tap sin mover, cancelaciones, diagnóstico). Unitarias 129/129. `tsc` sin errores.
- IA del Guerrero con navegación alrededor de columnas e intercepción, sin trampas; comparación antes/después en `docs/BALANCE_RESULTS_v0.4.txt`.
- Combates completos jugados con el teclado real (capturas en `capturas/` y `combates/`).

## Hecho, verificado sólo parcialmente
- Calidad visual: revisada en capturas por mí; no por una persona en pantalla real.
- Rendimiento: sólo CPU sin GPU. Memoria de texturas calculada (≈64 MB), no medida.
- Pipeline Blender: escrito, **no ejecutado**.

## No hecho
- Rediseño completo de HUD/menús/estadísticas/ajustes; coliseo reconstruido; música/efectos de sonido nuevos.
- Clases nuevas jugables (sólo la arquitectura).
- Pruebas en celular real y paquete Capacitor/Google Play (sólo guía).

Límites completos: KNOWN_ISSUES.md. Evaluación honesta de la mejora: docs/V03_VS_V04.md.
