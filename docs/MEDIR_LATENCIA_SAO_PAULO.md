# Cómo medir desde Argentina la latencia hacia São Paulo (sin contratar nada)

Objetivo: saber con datos reales cuánto bajaría el RTT (ida y vuelta) si el servidor de partidas estuviera en São Paulo en vez de Ohio, **antes** de pagar nada. Hoy el servidor está en Render (Ohio) y tus RTT medidos fueron 272–340 ms.

## Opción 1 — la página incluida (lo más simple, sirve en PC y en celular)
1. Abrí **`https://pregely46.github.io/arena-legends/beta/latencia.html`** (se publica junto con la beta; también está en `tools/latencia/latencia.html` y se puede abrir como archivo local).
2. Tocá **Medir** (tarda ≈ 30 s; la última fila, «Servidor del juego (Render)», puede tardar hasta ≈ 1 min si el servicio gratuito estaba dormido).
3. Tocá **Copiar resultado** y pegalo donde lo quieras comparar.
4. Repetilo en **cada dispositivo** (PC y celular), por **Wi-Fi** y por **datos móviles**, y en dos momentos del día (mediodía y noche).

La página hace 15 pedidos HTTPS cortos seguidos a cada destino (el primero abre la conexión y no cuenta) y muestra mediana, mejor, p90 y variación (p90 − mejor, un indicador del jitter). Los destinos son puntos de AWS que sirven solo para medir distancia de red: São Paulo (`sa-east-1`), Ohio (`us-east-2`, la región donde corre Render), Virginia y el servidor del juego. No envía tus datos a ningún lado.

**Cómo leerla**
| Si la mediana a São Paulo es… | Qué esperar (tabla de `AUDITORIA_MULTIJUGADOR.md`, Tabla 2) |
|---|---|
| ≤ 60 ms | RTT hacia un servidor en São Paulo ≈ el mismo valor + 10–20 ms de proceso: saltos del rival ≈ 0,2 % de los cuadros |
| 60–120 ms | ≈ 2 % de los cuadros con salto sin filtro; con filtro B ≈ 0 |
| > 150 ms | la ganancia de mudarse sería chica: conviene seguir con el filtro |
Lo que importa es **la diferencia** entre «Ohio» y «São Paulo» en la MISMA conexión. Cada jugador ve al rival según su propio RTT, así que conviene medirlo en los dos jugadores (o en todos los que vayan a jugar).

## Opción 2 — desde la línea de comandos (si preferís números de red «puros»)
```bash
ping -c 20 dynamodb.sa-east-1.amazonaws.com        # Linux / Mac
ping -n 20 dynamodb.sa-east-1.amazonaws.com        # Windows
```
Si el `ping` no responde (muchos proveedores bloquean ICMP), medí por HTTPS:
```bash
for i in $(seq 1 15); do curl -s -o /dev/null -w "%{time_connect} %{time_total}\n" https://dynamodb.sa-east-1.amazonaws.com/ping; done
```
La columna `time_connect` es ≈ 1 RTT hasta São Paulo (sin TLS). Repetí con `dynamodb.us-east-2.amazonaws.com` (Ohio) para comparar.

## Opción 3 — sitios de terceros
`https://www.cloudping.info` mide desde tu navegador contra todas las regiones de AWS (incluida São Paulo). Es una referencia ajena a este proyecto.

## Qué pasarme
El texto que copia la página (uno por dispositivo y tipo de conexión). Con eso se decide si vale la pena probar un servidor de prueba en São Paulo (se paga por hora y se destruye; no se contrata nada sin tu autorización).

## Notas honestas
- La página mide HTTPS (1 RTT sobre una conexión ya abierta + el tiempo de respuesta del destino), no WebSocket; sirve para comparar regiones, no para predecir al milisegundo el RTT del juego. El juego agrega ≈ 5–20 ms de proceso.
- Los endpoints de AWS usados (`dynamodb.<región>.amazonaws.com/ping`) responden 200 desde el entorno de desarrollo, pero **no se pudo ejecutar la página desde Argentina**: las cifras reales las tenés que medir vos.

## Actualización v0.8.8
`beta/latencia.html` ahora también abre un **WebSocket real** al servidor del juego y mide 40 mensajes ping/pong del protocolo (mediana, mejor, p90, máximo, desvío y tiempo de apertura). Es la medida que corresponde a la partida; las filas HTTP (AWS São Paulo/Ohio/Virginia) solo indican la distancia a cada región y **no son equivalentes**. Además informa en la línea «Gráficos» si el navegador dibuja por software (sin aceleración), lo que limita los FPS. Criterio de decisión: si la mediana de WebSocket a Render es ≥ 150 ms y la HTTP a São Paulo es ≤ 100 ms, conviene probar un servidor en São Paulo (`docs/FLUIDEZ_V08_8.md` §8).
