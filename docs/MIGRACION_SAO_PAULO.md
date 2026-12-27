# Migración del servidor de partidas a São Paulo (procedimiento, sin ejecutar)

Estado: **preparado, NO ejecutado**. No se contrató nada, no se tocó código ni se publicó ninguna versión. Render (Ohio) sigue siendo el servidor activo y queda como respaldo. Fecha de los precios: 2026-12-19 (búsqueda web; confirmar en la página oficial antes de pagar).

## 0. Cuándo conviene (regla de decisión)
Con `https://pregely46.github.io/arena-legends/beta/latencia.html` (3 mediciones, PC y celular, Wi-Fi y datos móviles):
- **Migrar** si la mediana de **WebSocket a Render ≥ 150 ms** y la mediana **HTTP a São Paulo ≤ 100 ms** (y la fila «Gráficos» dice «aceleración por hardware activa»; si dice «POR SOFTWARE», activar antes la aceleración en `chrome://settings/system`).
- **No migrar** si São Paulo no es claramente mejor que Ohio: el gasto no se justifica (`docs/FLUIDEZ_V08_8.md` §8).
Esta medición **no se realizó** (el asistente no controla el Chrome del dueño ni alcanza Render/Pages desde su entorno).

## 1. Alternativas en São Paulo (precios verificados por búsqueda web, 2026-12-19)
| Opción | Precio mensual | Recursos | Transferencia | Requisitos / riesgos | Confianza |
|---|---|---|---|---|---|
| **Akamai/Linode Nanode 1 GB, São Paulo** | **US$ 7,00** (US$ 0,0105/h; se factura por hora hasta el tope mensual) | 1 vCPU, 1 GB RAM, 25 GB SSD | 1 TB incluido; exceso US$ 0,007/GB | Tarjeta internacional; sin región de respaldo propia; copias de seguridad ≈ US$ 2/mes (opcional, dato de terceros) | **Alta** (página oficial de precios de São Paulo) |
| Vultr São Paulo, 1 vCPU / 1 GB | ≈ US$ 7,50–8,00 | 1 vCPU, 1 GB, 25 GB | 1 TB | Precio regional distinto del base (US$ 5); fuentes de terceros discrepan | Media |
| AWS Lightsail São Paulo (plan de US$ 5) | ≈ US$ 5 (**sin confirmar** en la página oficial) | 512 MB–1 GB según plan vigente | **½ de lo normal** (≈ 0,5 TB); exceso US$ 0,15/GB | Disponible desde 2026-06-12; transferencia más cara; facturación AWS (más compleja) | Media-baja |
| Fly.io región `gru` | ≈ US$ 3,1 (shared-cpu-1x 256 MB; recargo regional ×1,615) | 256 MB (alcanza: el servidor usa ≈ 53–64 MB) | cobro por GB de salida | Requiere tarjeta; contenedor, no VPS (otro flujo de despliegue); precios de dos páginas de Fly no coinciden | Media |
| Oracle Cloud Always Free (São Paulo) | US$ 0 | VM gratuitas (AMD micro / ARM A1) | no verificada | Pide tarjeta de verificación; **capacidad A1 en São Paulo agotada de forma crónica** (usuarios reportan días de reintentos con «Out of host capacity»); la región de origen se fija al registrarse | Baja para producción |
| Render | gratis | 0,1 CPU, Ohio, se duerme a los 15 min | — | Sin región en Sudamérica | Alta |

**Recomendación concreta: Akamai/Linode Nanode 1 GB en São Paulo (US$ 7/mes).** Motivos: es el único con precio confirmado en página oficial, facturación por hora (probar un día cuesta ≈ US$ 0,25 y se destruye sin compromiso), 1 TB incluido, un VPS común donde corre el mismo `node server/dist/index.cjs` que Render, y sobra capacidad (el servidor usa ≈ 2 % de un núcleo por partida y ≈ 55 MB). Lightsail es unos US$ 2 más barato en el papel pero su precio en São Paulo no está confirmado, la transferencia incluida es la mitad y el exceso cuesta 21 veces más. Oracle gratis no es confiable por la falta de capacidad.

**Costo mensual total esperado (Linode):** US$ 7,00 + impuestos/comisión de la tarjeta (varían; no estimables aquí) = **≈ US$ 7–9 por mes (≈ US$ 84–108 al año)**. Con copias de seguridad: ≈ US$ 9. Transferencia: una partida envía ≈ 20 estados/s por jugador; con decenas de partidas simultáneas queda muy por debajo de 1 TB. Nombre de host con TLS: gratis (ver §3), o ≈ US$ 10–15/año si se compra un dominio propio. **Supabase sigue gratis y se comparte.**

## 2. Qué necesita autorización o acción del dueño (no se puede hacer sin él)
1. Autorizar el gasto (≈ US$ 7/mes) y **crear la cuenta** de Akamai/Linode con su tarjeta (datos de facturación: solo el dueño).
2. Autorizar los servicios nuevos que hoy están fuera de la política del proyecto (solo Render y Supabase): el VPS, Let's Encrypt (certificados) y un nombre de host (DuckDNS u otro). `CLAUDE.md` lo prohíbe sin autorización puntual.
3. Pegar la clave **secreta** de Supabase (`SUPABASE_SECRET_KEY`) en el servidor nuevo, igual que en Render (nunca en el repo ni en el chat).
4. Autorizar una publicación en `beta/` con el servidor nuevo (ver §5): cambia la configuración del cliente.

## 3. Procedimiento (VPS Ubuntu 24.04 LTS en São Paulo)
**3.1 Crear el servidor.** Panel de Linode → Create Linode → Región **São Paulo, BR** → Shared CPU **Nanode 1 GB** → Ubuntu 24.04 → clave SSH (no contraseña) → Cloud Firewall: entrada TCP 22 (solo desde la IP del dueño), 80 y 443 (todos); todo lo demás cerrado.
**3.2 Nombre de host (obligatorio para `wss://`).** Opciones sin costo: subdominio gratuito de DuckDNS apuntando a la IP del VPS; o un dominio propio. (Los hosts «IP.sslip.io» funcionan pero comparten el límite de certificados de Let's Encrypt: no recomendado.)
**3.3 Instalar.**
```bash
apt update && apt -y upgrade
apt -y install curl ca-certificates caddy ufw
curl -fsSL https://deb.nodesource.com/setup_22.x | bash - && apt -y install nodejs   # Node 22, igual que Render
useradd --system --create-home --shell /usr/sbin/nologin arena
```
**3.4 Subir el servidor** (desde una PC con el repo en la rama `claude/arena-legends-v0.8-online`; el paquete ya es autosuficiente salvo dos módulos opcionales):
```bash
npm ci --include=dev && npm run build:server         # genera server/dist/index.cjs
scp server/dist/index.cjs usuario@HOST:/home/arena/index.cjs
```
**3.5 Variables de entorno** (archivo `/etc/arena-legends.env`, `chmod 600`, propietario root; **la clave secreta solo aquí**):
```
NODE_ENV=production
PORT=8787
ALLOWED_ORIGINS=https://pregely46.github.io
MAX_CONCURRENT_MATCHES=20
SUPABASE_URL=https://feievnfgdjwrtalmoyms.supabase.co
SUPABASE_PUBLISHABLE_KEY=<la clave publicable, igual que en Render>
SUPABASE_SECRET_KEY=<la clave secreta del dueño>
TRUST_PROXY=1
```
(Mismas validaciones, límites de tasa y comprobación de origen que en Render: no se relaja nada.)
**3.6 Servicio.** `/etc/systemd/system/arena-legends.service`:
```
[Unit]
Description=ARENA LEGENDS servidor de partidas
After=network-online.target
[Service]
User=arena
EnvironmentFile=/etc/arena-legends.env
ExecStart=/usr/bin/node /home/arena/index.cjs
Restart=always
RestartSec=2
NoNewPrivileges=true
[Install]
WantedBy=multi-user.target
```
`systemctl enable --now arena-legends`. **3.7 TLS y proxy** (`/etc/caddy/Caddyfile`; Caddy obtiene y renueva el certificado solo y reenvía WebSocket):
```
TU-HOST.duckdns.org {
  reverse_proxy 127.0.0.1:8787
}
```
`systemctl reload caddy`. **3.8 Verificar:** `curl https://TU-HOST.duckdns.org/health` debe devolver `{"ok":true,…}` y, desde una página que NO sea `pregely46.github.io`, el WebSocket debe ser rechazado con 403 (comprobación de origen intacta).

## 4. Probar sin reemplazar nada
El cliente fija la URL del servidor al compilar (`online.config.json`); `?server=` solo funciona en local. Por eso hay que publicar **una copia aparte** (p. ej. `beta-sp/`, con `serverUrl` = `wss://TU-HOST…`) y una copia de `latencia.html` apuntando al host nuevo. Eso requiere una modificación pequeña de configuración y de `scripts/deploy-pages-beta.sh`, **no hecha ahora** (la instrucción actual es no tocar código ni publicar). Con eso: (a) medir WebSocket a São Paulo vs Render desde la misma conexión; (b) jugar 2–3 partidas entre PC y celular con `?netdebug=1` y comparar RTT, saltos y golpes; (c) vigilar CPU/memoria del VPS (`htop`) durante una partida.
**Criterio de éxito:** mediana de WebSocket ≤ 100 ms (idealmente ≤ 80) y RTT de ambos jugadores menor que con Render. **Importante:** los dos jugadores de una partida deben usar el **mismo** servidor; con Render y São Paulo activos a la vez, cada enlace de beta apunta a uno solo.

## 5. Corte y respaldo
- **Respaldo:** Render no se toca (mismo código, mismas claves, mismas tablas). Se mantiene para volver atrás. Supabase se comparte: las recompensas y el Elo ya son idempotentes por partida, así que no hay riesgo de duplicados por tener dos servidores, siempre que cada sala viva en un solo servidor.
- **Corte:** una vez aprobada la prueba, cambiar `serverUrl` en `online.config.json` a `wss://TU-HOST…`, reconstruir y publicar primero en `beta/`, y solo después de comprobarlo en la raíz (con autorización del dueño).
- **Reversión (1 paso):** volver `serverUrl` a `wss://arena-legends-server.onrender.com` y republicar; o, si el VPS falla, el cliente muestra «no se pudo conectar» sin perder datos (cuentas y economía están en Supabase).
- **Apagado del gasto:** destruir el Linode desde el panel detiene la facturación horaria.

## 6. Mantenimiento mínimo
`apt upgrade` mensual; `journalctl -u arena-legends -f` para ver el log; reinicio automático (`Restart=always`); renovación de certificado automática (Caddy). Sin base de datos local: nada que respaldar en el VPS salvo el archivo `.env`.

## 7. Lo que NO se verificó
Latencia real desde Argentina a São Paulo, a Ohio ni por WebSocket; aceleración gráfica del Chrome del dueño; que las tarifas de terceros (Vultr, Lightsail, Fly) estén vigentes; impuestos y comisiones de la tarjeta; que Linode acepte la tarjeta del dueño. Todo se resuelve con la medición de §0 y con la página oficial de precios antes de pagar: <https://www.akamai.com/es/cloud/pricing/sao-paulo>.
