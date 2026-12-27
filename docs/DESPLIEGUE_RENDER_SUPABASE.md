# Despliegue del modo online: Render + Supabase (v0.8)

Guía para quien **no programa**. El juego sigue publicado en GitHub Pages (mismo enlace). Sólo la parte online necesita dos servicios gratuitos:

| Servicio | Para qué | Dónde queda cada cosa |
|---|---|---|
| **Render** (plan gratuito) | Ejecuta el servidor que arbitra los combates (`server/`) | Panel de Render → *Environment* |
| **Supabase** (plan gratuito) | Cuentas, perfil, monedas, ranking, amigos | Panel de Supabase → *SQL Editor* y *Authentication* |

> **Regla de oro:** las claves privadas (`sb_secret_…`) se pegan **sólo** en el panel de Render. Nunca en GitHub, nunca en el chat, nunca en `online.config.json`.

Sin Render/Supabase el juego **funciona igual en modo offline**; el botón JUGAR ONLINE avisa con claridad que el servidor no está disponible.

---

## PARTE 1 · Supabase (una sola vez)

Proyecto ya creado: `arena-legends` (región Ohio, plan Free).

### 1.1 Crear las tablas y la seguridad (SQL Editor)
1. Entrá a Supabase → proyecto **arena-legends** → menú izquierdo **SQL Editor** → **New query**.
2. Abrí en GitHub el archivo `supabase/migrations/20260101000001_core.sql`, copiá **todo** su contenido, pegalo y apretá **Run**. Debe decir *Success. No rows returned*.
3. Repetí con `20260101000002_security.sql` (permisos y RLS) y luego con `20260101000003_functions.sql` (funciones). **Siempre en ese orden.**
4. Nada de esto borra datos existentes (las tablas usan `create … if not exists`). La migración 2 sólo se ejecuta **una vez** (si la repetís dará un aviso de política duplicada, sin daño).

### 1.2 Comprobar que quedó seguro
En **Table Editor** cada tabla debe mostrar el candado «RLS enabled». En **Authentication → Policies** sólo deben existir políticas de lectura (`*_read_own`). No hay políticas de escritura: los jugadores no pueden modificar monedas, rango ni inventario.

### 1.3 Autenticación
**Authentication → Providers → Email**: activado (por defecto). Para empezar conviene dejar *Confirm email* **activado** (más seguro). 
**Authentication → URL Configuration**:
- *Site URL*: `https://pregely46.github.io/arena-legends/`
- *Redirect URLs* (agregar): `https://pregely46.github.io/arena-legends/**`
(Así los correos de confirmación y de recuperar contraseña vuelven al juego.)

> El plan gratuito envía pocos correos por hora con el remitente de Supabase: alcanza para pruebas con amigos. Para más usuarios hay que configurar un SMTP propio (decisión tuya, fuera de esta versión).

### 1.4 Dónde conseguir cada dato
En el panel de Supabase → **Project Settings → API Keys** (o *API*):
- **Project URL** → `https://feievnfgdjwrtalmoyms.supabase.co` (ya conocida; es pública).
- **Publishable key** (`sb_publishable_…`) → pública por diseño; va en `online.config.json` (campo `supabasePublishableKey`) y también en Render.
- **Secret key** (`sb_secret_…`) → **privada**. Sólo va en Render (`SUPABASE_SECRET_KEY`).

---

## PARTE 2 · Render (servidor de partidas)

En el formulario **New Web Service** (plan Free, $0, 512 MB / 0,1 CPU) cargá exactamente:

| Campo | Valor |
|---|---|
| **Name** | `arena-legends-server` |
| **Language** | `Node` |
| **Branch** | `claude/arena-legends-v0.8-online` (cuando la PR se fusione: la rama de producción) |
| **Region** | `Ohio (US East)` (la misma que Supabase: menos latencia) |
| **Root Directory** | *(vacío: raíz del repositorio)* |
| **Build Command** | `npm ci --include=dev && npm run build:server` |
| **Start Command** | `npm run start:server` |
| **Instance Type** | `Free` |
| **Health Check Path** (Advanced) | `/health` |
| **Auto-Deploy** | *No* (desplegás vos cuando quieras) |

**Environment Variables** (Advanced → Add Environment Variable):

| Variable | Valor | ¿Secreta? |
|---|---|---|
| `NODE_VERSION` | `22` | no |
| `NODE_ENV` | `production` | no |
| `ALLOWED_ORIGINS` | `https://pregely46.github.io` | no (sin barra final) |
| `SUPABASE_URL` | `https://feievnfgdjwrtalmoyms.supabase.co` | no |
| `SUPABASE_PUBLISHABLE_KEY` | `sb_publishable_…` | no (pública) |
| `SUPABASE_SECRET_KEY` | `sb_secret_…` | **SÍ: sólo aquí** |
| `MAX_CONCURRENT_MATCHES` | `6` | no (conservador para 0,1 CPU) |

Apretá **Deploy Web Service**. La primera construcción tarda unos minutos. Al terminar Render muestra la URL pública, algo como `https://arena-legends-server.onrender.com`.

**Comprobación:** abrí `https://<tu-servicio>.onrender.com/health` en el navegador: debe mostrar un JSON con `"ok":true` y `"accounts":true`.

### Plan gratuito: qué esperar (importante)
- El servicio **se duerme tras ~15 min sin tráfico**. La primera conexión tarda ~30–60 s en despertarlo; el juego lo muestra («Preparando el servidor online…», con botón cancelar) y no usa tráfico artificial para mantenerlo despierto.
- Con 0,1 CPU y 512 MB el servidor está dimensionado para **pocas partidas simultáneas** (ver `docs/LOAD_TEST_v0.8.txt`). Si hay más demanda, el servidor responde «lleno» en vez de degradar las partidas.
- Si el servidor se reinicia (despliegue, caída), las partidas en curso se **cancelan sin ganador ni recompensas** (nadie pierde por un fallo del servidor).

### Alternativa con Blueprint
El archivo `render.yaml` de la raíz describe lo mismo (plan `free`, región `ohio`). En Render: *New → Blueprint* y elegí el repositorio; te pedirá las dos claves de Supabase (marcadas `sync: false`).

---

## PARTE 3 · Conectar el juego publicado con el servidor

1. Copiá la URL de Render y cambiala a `wss://` (ejemplo: `wss://arena-legends-server.onrender.com`).
2. En `online.config.json` completá `serverUrl` y `supabasePublishableKey` (ambos son **públicos**) y recompilá (`npm run build`).
3. Publicá en Pages siguiendo `docs/DESPLIEGUE_GITHUB_PAGES.md` (mismo enlace de siempre).

> Mientras `serverUrl` esté vacío el juego **no ofrece** el modo online como activo: muestra «servidor online no configurado» y todo lo offline sigue igual.

---

## Qué hace falta de tu lado (resumen)
1. Ejecutar las 3 migraciones SQL en Supabase (parte 1.1).
2. Configurar *URL Configuration* de Auth (1.3).
3. Crear el servicio en Render con los valores de arriba y pegar **tu** `SUPABASE_SECRET_KEY` allí.
4. Pasarme (o poner en `online.config.json`) la URL `wss://…` del servidor y la *publishable key* para publicar.

## Variables de entorno de referencia
Ver `.env.example` (todos los valores son falsos). Límites ajustables: `MAX_CONNECTIONS`, `MAX_CONN_PER_IP`, `MAX_ROOMS`, `RECONNECT_GRACE_SEC`, `PAUSE_BUDGET_SEC`, `ROOM_TTL_SEC`.

## Apagado ordenado
Render envía `SIGTERM` al reiniciar: el servidor cancela las partidas activas sin ganador ni recompensas, cierra los sockets con un código de mantenimiento y termina. Los clientes lo muestran y vuelven al menú online.
