# Modo online v0.8 — arquitectura, seguridad y alcance

Estado honesto: el **código y las pruebas locales están completos**; el servidor real (Render) y la base real (Supabase) **no se pudieron probar desde el entorno de desarrollo** (esos hosts no son alcanzables). Todo lo verificado se probó contra el servidor real ejecutado localmente, un PostgreSQL 16 local con las migraciones reales y un doble de pruebas que imita la API HTTP de Supabase (`tests/db/shim.ts`). Ver «Qué está verificado y qué no» al final.

## 1. Arquitectura

```
 Navegador / iPhone (GitHub Pages, mismo enlace)         Render (Node + ws)                 Supabase
 ┌──────────────────────────────────────────┐  wss  ┌──────────────────────────┐  HTTPS  ┌──────────────────┐
 │ Phaser + src/sim (sólo PREDICCIÓN visual) │◄────►│ server/: salas, colas,   │───────►│ Auth (email+pass)│
 │ src/net: cliente ws, Predictor, Auth      │      │ Match autoritativo 60 Hz │ (clave │ Postgres + RLS   │
 │ clave PUBLICABLE sólo                     │ HTTPS│ (src/sim, el mismo código)│  secreta│ funciones SQL    │
 └──────────────┬───────────────────────────┘ ─────►│ valida token, premia     │ sólo   │ (sólo service_   │
                │  (auth: signUp/signIn/recover)     └──────────────────────────┘ aquí)   │  role las ejecuta)│
                └────────────────────────────────────────────────────────────────────────►└──────────────────┘
```

- **Servidor autoritativo** (`server/`): corre `Match` de `src/sim` a paso fijo 1/60 s. El cliente envía *intenciones* (movimiento, apuntado, botones) con número de secuencia; el servidor decide posiciones, daño, recargas y ganador. El cliente corre la misma simulación sólo para predecir su propio personaje y se reconcilia con las instantáneas (cada 4 ticks, ≈15/s). La simulación sigue sin importar Phaser, DOM ni `src/shop`.
- **Sin servidor el juego sigue siendo offline**: JUGAR (rápida/clasificatoria local/entrenamiento) y todo v0.7 permanecen intactos y con los mismos datos locales.
- **Backend intercambiable** (`server/backend.ts`): `GuestBackend` (sin Supabase: sólo invitados, salas privadas y cola casual sin recompensas persistentes) y `SupabaseBackend` (cuentas, perfil, economía, ranking, amigos). Se elige al arrancar según las variables de entorno.
- **Supabase por HTTP simple** (sin `supabase-js`, para no engordar el HTML): el cliente usa sólo la **clave publicable**; el servidor verifica el token del usuario con `GET /auth/v1/user` y llama a funciones SQL con la **clave secreta**, que existe únicamente como variable de entorno en Render.

## 2. Modos online

| Modo | Requiere cuenta | Premios | Revancha |
|---|---|---|---|
| Sala privada (código de 6 caracteres + enlace `?room=CÓDIGO`) | No | No cuentan para ranking | Sí |
| Cola casual | No (invitado permitido) | Sólo si **ambos** son cuentas | Sí |
| Clasificatoria online | **Sí** (ambos) | XP, monedas, puntos Elo | No (nueva búsqueda) |

Sólo se muestran como disponibles los modos que el servidor realmente ofrece (mensaje `welcome` con `ranked: backend.accounts`). Nunca se reemplaza a un humano por un bot: si el rival no está, se espera, se cancela o se avisa.

Flujo de la sala: crear sala → código → el amigo entra → sala de espera con los dos nombres → cada uno elige luchador y arena (la del anfitrión) → ambos «Listo» → cuenta regresiva sincronizada → combate con control independiente → mismo resultado para ambos → revancha / volver al menú.

## 3. Protocolo (`src/net/protocol.ts`)

JSON sobre WebSocket (`ws`), mensajes con campo `t`. Los errores son **códigos estables** (`room_not_found`, `room_full`, `rate_limited`, `auth_required`, `auth_unavailable`, `bad_version`…) que el cliente traduce a los 6 idiomas; el servidor nunca manda texto para mostrar.

- Handshake: `hello{v, name, token?}` → `welcome{cfg}`; sesiones reanudables con token de sesión (recarga de pestaña / Safari suspendido / corte de red).
- Entrada: `[seq, mx, my, flags, pressMask, ax, ay]` por tick; instantáneas servidor→cliente cada `SNAPSHOT_EVERY` ticks (por defecto 3 desde v0.8.4); `hello.caps` bit 0 = el cliente entiende el estado compacto (`snap.c = 1`, ver `src/net/snapshot.ts`); sin ese bit el servidor envía el estado completo. `hello.caps` bit 1 (v0.8.5) = el cliente acepta `{t:'pin', f}`: la entrada más nueva del rival, reenviada al instante cuando cambia (dirección, básico/libre o apuntado libre > 40 px); el predictor la aplica y «la más nueva gana» frente al estado (`Predictor.onPeerInput`). El bucle del servidor usa un calendario monótono absoluto y envía un solo estado por pasada.
- Genérico: `{t:'api', id, op, a}` → `{t:'api.r', id, ok, code?, d?}`; operaciones: `account, profile.set, welcome.claim, shop.buy, loadout.save, lb, history, friends, friend.search, friend.add, friend.respond`. `{t:'invite', to}` → `{t:'invited', from, code}` (invitación a un amigo conectado).

## 4. Desconexión y cierre

- Si un jugador pierde la conexión, el combate se pausa y hay **gracia de 25 s** (`RECONNECT_GRACE_SEC`, 5–120) para reanudar; presupuesto de pausas acotado (`PAUSE_BUDGET_SEC`, 12 s). Pasado el plazo gana el rival sin inflar recompensas (partidas no terminadas cuentan sólo si duraron ≥ 15 s).
- Apagado ordenado (`SIGTERM` de Render): se avisa a los clientes, las partidas en curso se **cancelan sin ganador ni recompensas** y se cierran los sockets.
- Salas vacías o vencidas se recolectan (`ROOM_TTL_SEC`, `ENDED_ROOM_TTL_SEC`).

## 5. Seguridad (modelo y límites)

**Lo que se hace:**
- Servidor autoritativo: el cliente no puede declarar daño, posición ni ganador. Entradas validadas y acotadas (rango, tipos, tamaño de mensaje, frecuencia).
- Límites: conexiones totales y por IP, partidas y salas máximas, *buckets* de mensajes por conexión (incluido `api`), límite de intentos de código de sala (8 fallidos/min por jugador → `rate_limited`), orígenes permitidos (`ALLOWED_ORIGINS` obligatorio en producción), tamaño máximo de mensaje (8 KiB).
- Cuentas: contraseña **nunca** se guarda en el juego (sólo los tokens de sesión en `localStorage`); el servidor revalida el token con Supabase en cada `hello`.
- Base de datos: RLS activo en todas las tablas; el navegador sólo puede **leer** sus propias filas; no hay `insert/update/delete` para `anon`/`authenticated`; todas las escrituras pasan por funciones `security definer` ejecutables sólo por `service_role`. Precios, moneda y disponibilidad salen del catálogo del **servidor**; las recompensas las calcula el servidor con topes también en SQL (XP ≤ 1000, monedas ≤ 500 por operación); las operaciones sensibles son idempotentes (claves de operación). Anti-farmeo de ranking: más de 5 partidas clasificatorias contra el mismo rival en 24 h no mueven puntos.
- Secretos: ninguna clave privada en el repositorio ni en el HTML (`tests/security.test.ts` escanea el repositorio y `dist/index.html`).

**Lo que NO se afirma:** no es «a prueba de trampas». Quedan sin cubrir: bots/automatización que envíen entradas válidas (aimbots), colusión fuera del juego salvo el tope por pareja, múltiples cuentas por persona (no hay verificación de identidad), latencia desigual (el que tiene más ping actúa más tarde; no hay compensación de lag), y que el plan gratuito de Supabase/Render tiene límites de correos, conexiones y «dormido».
La tienda y la economía **offline** (v0.7) siguen siendo locales y editables, y **no** se importan a la cuenta online (empezar de cero es una decisión de diseño: nada local se toma como confiable).

## 6. Economía, ranking y social online

- **Economía online separada** de la local: monedas/gemas/inventario en Supabase; regalo de bienvenida único (300 monedas, idempotente); compras validadas por el servidor; equipamiento por clase (`loadout`) validado contra lo que la cuenta realmente posee. Recompensas por partida: victoria 60 XP / 30 monedas, empate 35/15, derrota 25/10, ×1,25 en clasificatoria.
- **Ranking Elo** (K = 40 con < 10 partidas, 24 luego), emparejamiento por ventana creciente `100 + 20·segundos` (máx. 1000). Tablas: mundial, por país, entre amigos, por personaje (mejor victorias por clase). Historial de partidas y maestría por personaje.
- **Amigos**: buscar por nombre, solicitar, aceptar, rechazar, cancelar, quitar, invitar a una sala; presencia real (en línea / en partida) que respeta la privacidad elegida en el perfil. Sin chat, voz ni gremios.

## 7. Qué está verificado y qué no

Verificado (ver `docs/TEST_RESULTS_v0.8.txt`): simulación y protocolo (unitarias), dos clientes de navegador independientes contra el servidor real local (Chromium; WebKit emulando iPhone), cuentas/economía/ranking/amigos contra PostgreSQL local con las migraciones reales, políticas RLS y permisos, carga progresiva 2/4/10/20 jugadores y latencia 50–250 ms, escaneo de secretos.

**No verificado (no hay forma desde el entorno):** Supabase real (límites de correo, políticas de contraseña, tiempos), Render real (arranque en frío del plan gratuito: la primera conexión puede tardar ≈30–60 s; por eso el juego muestra «Preparando el servidor online…» con botón de cancelar y **no** hace pings artificiales), iPhone/Android físicos, FPS en celulares modestos, partidas entre humanos reales en redes móviles distintas.

## 8. No implementado / parcial

- Banners de perfil y clase favorita elegible (la favorita se deriva de la más jugada).
- La recuperación de contraseña envía el correo, pero el retorno desde el enlace del correo hacia el juego no está integrado (se restablece en la página de Supabase).
- Ítems de tipo «recompensa» no comprables online; sin temporadas ni reinicios de ranking.
- Sin compensación de lag, sin repeticiones, sin espectadores, sin 2v2 online (fuera del alcance de v0.8).
