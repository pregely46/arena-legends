# Audio v0.10 — rediseño del lenguaje sonoro

> **Honestidad primero:** en este entorno no hay salida de sonido ni nadie escuchó el resultado. Lo verificado es carga, disparadores, niveles y espectro (numérico). La calidad percibida (¿suena maduro? ¿en el altavoz de un iPhone?) **está pendiente de una escucha real**; no marcar "calidad auditiva verificada" hasta entonces.

## Diagnóstico (por qué sonaba infantil)
- `tick` (cuenta regresiva) era un `square` de 660 Hz de 0,12 s; `go`, dos `square` a 880/1320 Hz; clic y hover, `square`/`triangle` agudos.
- Hechizos del Mago: `arcane` = barrido de `triangle` ascendente (el «pew»), `nova` (hielo) = cuatro senos agudos en acorde (campanilla), `shield` = arpegio de `triangle`, `stun` = acorde de senos de 1,5–2 kHz, `fireCharge` = diente de sierra ascendente.
- Victoria / ascenso / nivel / logro: arpegios de osciladores `triangle` (melodías de juguete).
- Esas síntesis seguían sonando **debajo** de las muestras (parámetro `synth`) y como único sonido hasta que se decodificaban las muestras.

## Qué cambió
1. **Muestras derivadas** (`tools/audio/derive_v010.py`, reproducible, semilla fija): se generan a partir de las muestras Kenney CC0 ya versionadas (`softH`, `punchH`, `woodL`, `bell`, `metalH`, `glassH/L`, `plateH`, `latch`…) y de ruido filtrado propio. Archivos nuevos en `assets/audio/sfx/`: `drum_0-2`, `gong_0`, `whoosh_0-1`, `fire_0-1`, `frost_0-1`, `arcane_0-1`, `tap_0-1`, `seal_0`, `coin_0`, `fanfare_0`, `lament_0`, `chime_0` (1,1 MB en total; el HTML crece ≈ 1,1 MB).
2. **Capas nuevas** en `src/game/audioPlan.ts` (con `synth: 0` = reemplazo total) para `tick`, `tickLast`, `go`, `click`, `hover`, `ready`, `deny`, `win`, `lose`, `draw`, `rankup`, `levelup`, `unlock`, `rankdown`, `buy` y, para el Mago, `arcane`, `fireCharge`, `fireLaunch`, `blink`, `nova`, `shield`, `stun`.
3. **Respaldo maduro** (`audio.ts`, `synth()`): mientras las muestras no están decodificadas o si fallan, esos eventos suenan como golpes graves/ruido filtrado (seno que cae + ruido paso-bajo), **sin tonos agudos ni melodías**.
4. **Cuenta regresiva:** tres golpes graves de tambor (uno por número real: 3, 2, 1; el «1» algo más agudo y seco) y el inicio con gong/campana grave + golpe metálico. `fight.ts` llama `tick`/`tickLast` por evento `countdown` de la simulación; no cambia los tiempos.
5. **Compra confirmada:** `buy` (moneda + sello) en vez de `unlock`; sólo al éxito (la llamada sigue en el camino de éxito de `shop.ts`).

## Inventario por familia (estado)
| Evento | Fuente | Estado |
|---|---|---|
| Cuenta regresiva 3-2-1 | `drum_*` (softH+punchH+woodL, CC0, bajados de tono) | implementado; **sin escucha** |
| Inicio de combate | `gong_*` (bell+metalH+plateH, CC0) | implementado; sin escucha |
| Mago: bola de fuego (carga / lanzamiento) | `whoosh_*`, `fire_*` (ruido filtrado + chasquidos + softM) | implementado; **procesamiento propio, no grabación** |
| Mago: impacto de fuego | `softH` + síntesis grave (ya existía) | sin cambios |
| Mago: hielo (nova) | `frost_*` (viento filtrado + glassH/L) | implementado; sin escucha |
| Mago: arcano básico / escudo / parpadeo / aturdir | `arcane_*` (bell grave + oleaje), `plateL/metalL`, `whoosh` | implementado; sin escucha |
| Mago: electricidad | no existe como habilidad del Mago en la simulación actual | no aplicable |
| UI: navegación / confirmar / error | `tap_*` (woodL) a volumen bajo | implementado |
| Victoria / derrota / empate | `fanfare_0` / `lament_0` / `bell` | implementado; sin escucha |
| Ascenso de rango / nivel / logro | `chime_0` | implementado |
| Pasos, golpes, armadura, esquivas, trampas | muestras v0.5.2 (sin cambios) | sin cambios |

## Faltantes de recurso (para llegar a calidad «profesional» real)
No hay material suficiente para un fuego/hielo/chispa **grabados**. Pedido concreto (CC0 o licencia redistribuible, WAV/OGG 44,1 kHz, ≤ 1,5 s salvo ambiente):
1. Llamarada/ignición (3 variantes) y impacto de fuego con crepitación (3).
2. Fractura de hielo/cristal con viento (3) y congelación (2).
3. Descarga eléctrica corta (3), sólo si se añade una habilidad eléctrica.
4. Público/murmullo de coliseo (loop 20–30 s) y viento (loop) para ambientación; ovación breve (1).
5. Tambor de guerra grabado (3 golpes) y gong/campana grave (2) para sustituir los derivados.
Mientras tanto la capa ambiental queda **en silencio** (no se inventó ruido de ambiente).

## Pruebas
- `tests/audioPlan.test.ts`: consistencia de capas, grupos existentes, formato y duración de los WAV, y que cuenta regresiva/hechizos usen muestras.
- `tests/browser/audio.py`: 20/20 (nada antes del gesto, 86 muestras decodificadas, fundidos, ducking, volúmenes independientes, consola limpia).
- Análisis numérico (centroide/frecuencia dominante) de los derivados: tambores con centroide 160–210 Hz; el gong 450 Hz; ninguno con energía dominante en tono puro agudo.
