# Audio v0.10.1 — ambiente por arena

**Qué es:** una capa de ambiente **sintetizada** en el motor de audio existente (`src/game/audio.ts`), sin archivos de sonido nuevos y sin licencias que registrar. Cuelga de `audio.music('combat', arena)`, que ya llaman el combate local y el online.

| Arena | Capas (ruido rosa filtrado + modulación lenta) |
|---|---|
| Coliseo | murmullo lejano de público (pasa-banda ancha), rumor grave, chasquidos dispersos de brasas |
| Ruinas | viento (pasa-banda con barrido lento y variación de nivel), hojas (agudos tenues), rumor de piedra |
| Santuario | aire frío (pasa-bajos suave), brillo helado muy tenue con variación lenta, rumor grave |

**Mezcla:** bus propio `ambBus` conectado a la mezcla general, con el volumen de «efectos» del usuario (con efectos en 0 queda en 0). Nivel medido en el bus: RMS −33…−39 dBFS, pico −20…−25 dBFS, muy por debajo de los impactos y de los avisos de hechizo; no hay tonos ni melodías, para no competir con las señales de juego.

**Ciclo de vida (verificado):** una sola cama a la vez; entra con fundido (~0,8 s); sale con fundido corto y se desconecta y libera a los 1,4 s; se corta con la pestaña oculta y se reanuda al volver; no suena en el menú; ocho cambios de arena seguidos no acumulan nodos (`stats.ambLive`). No agrega temporizadores periódicos.

**Pruebas:** `tests/browser/ambience.py` (23 comprobaciones: arena correcta, nivel acotado, timbre distinto entre arenas —centroides 3086 / 2665 / 1181 Hz—, salida, pestaña oculta, efectos en 0, sin errores de consola) y la regresión `tests/browser/audio.py`.

**Qué NO está verificado:** cómo suena. No hay parlantes ni escucha humana en este entorno. Las comprobaciones son instrumentales. Para que una persona lo juzgue: `tools/audio/capturar_ambiente.py` genera un WAV por arena (nivel real del bus, bajo) y una copia normalizada a −3 dBFS de pico sólo para juzgar el timbre. Si no convence, las constantes están agrupadas en `startAmb()`; si no se quiere, basta quitar la llamada `applyAmbience()` de `applyMusic()`.
