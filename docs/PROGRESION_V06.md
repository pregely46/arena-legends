# Progresión, clasificación y perfil — ARENA LEGENDS v0.6

Todo es **local**: se guarda en el navegador del dispositivo (`localStorage`). No hay cuentas, servidor, jugadores reales ni posiciones mundiales. La «Clasificación» mide resultados tuyos contra la IA en este dispositivo (la propia pantalla lo dice).

Código: `src/meta/` (lógica pura y probada, sin Phaser ni DOM) y `src/game/scenes/{profile,ranking,challenges,achievements,characters,results}.ts` (presentación). Todos los números viven en un solo lugar por tema (`ranks.ts`, `xp.ts`, `challenges.ts`, `achievements.ts`, `cosmetics.ts`).

## Rangos y puntos (`src/meta/ranks.ts`)
| Rango | Puntos | Divisiones | IA recomendada |
|---|---|---|---|
| Bronce | 0–499 | III · II · I | Fácil |
| Plata | 500–999 | III · II · I | Fácil |
| Oro | 1000–1499 | III · II · I | Normal |
| Platino | 1500–1999 | III · II · I | Normal |
| Diamante | 2000–2499 | III · II · I | Difícil |
| Maestro | 2500–2999 | (sin divisiones) | Difícil |
| Leyenda | ≥ 3000 | (sin divisiones) | Difícil |

Cada rango tiene una insignia distinta (forma y color; `src/game/badges.ts`, dibujada por código, sin imágenes).

- **Victoria +25**, **derrota −15** (Bronce–Platino; −18 Diamante, −20 Maestro/Leyenda), **empate 0**. Nunca baja de 0.
- La IA de la clasificatoria **se elige sola según el rango** (`recommendedDiff`); el selector de dificultad no aparece. La pantalla de selección muestra los puntos que darían ganar o perder.
- Contra una IA **más difícil** que la recomendada: victoria +30 (×1,2) y derrota atenuada (×0,8). Contra una **más fácil** no se «cultiva»: la victoria deja de dar puntos al pasar el tope de esa IA (Fácil: 1000, Normal: 2000).
- **Abandonar o cerrar la página en plena clasificatoria = una derrota** (y sólo una). Se guarda una marca «pendiente» al empezar; si no termina bien, la próxima vez que se abre el juego se resuelve como derrota (`resolvePending`), una única vez (ver `tests/browser/ranked.py`).
- Una partida **no se cuenta dos veces**: cada partida tiene un `id`; `applyMatch` ignora los repetidos (`profile.recent`/`progress.recent`). Probado con recargas, revanchas y doble envío (`tests/profile.test.ts`, `tests/browser/meta.py`).
- Ascensos/descensos se muestran en resultados (banner de ascenso). **Entrenamiento no cambia nada.** Partida rápida da XP pero no puntos.
- Dificultad de Leyenda: en Maestro y Leyenda cada victoria suma 25 y cada derrota resta 20, así que sólo sube quien gana más del 44 % de sus clasificatorias contra la IA difícil. Cálculo teórico (no medido con personas): con un 60 % de victorias el avance medio es de unos 7–9 puntos por partida, es decir, **unas 350 partidas clasificatorias de 0 a 3000**; con un 50 % son bastantes más y con menos del 44 % no se llega. Las reglas de puntos están cubiertas por `tests/profile.test.ts` y `tests/meta.test.ts`.

## XP y niveles (`src/meta/xp.ts`)
- 100 niveles. Coste de L → L+1: `70 + 8·(L−1) + 0,06·(L−1)²` (nivel 2 = 70 XP, nivel 10 = 931 acumulados, nivel 100 = 64.856 acumulados). Los primeros niveles vuelan; luego se espacian. Configurable en `XP_CFG`.
- XP por partida: jugar +30, ganar +40, empate +15, victoria contra IA difícil +15 / normal +6, clasificatoria +20, +2 por minuto (máx. 5), +25 la primera vez que usás una clase en el día. Tope 160 por partida (sin retos ni logros). **Abandonar no da XP.** Entrenamiento: 0.
- Subir de nivel muestra animación y sonido (`levelup`) en resultados y puede desbloquear cosméticos. **Nada da ventaja de combate.**

## Maestría por clase
Cada una de las seis clases tiene nivel y XP propios (jugar +15, ganar +25, clasificatoria +10, máx. 20 de bonificación), partidas, victorias/derrotas, % de victorias y mejor racha. Las recompensas son cosméticas (avatares, títulos).

## Desafíos (`src/meta/challenges.ts`)
- 3 diarios y 3 semanales por periodo, elegidos de un banco de 19 (11 diarios, 8 semanales) con una semilla determinista por fecha. Se basan en eventos reales de partidas (victorias, esquivas, clases usadas, daño, clasificatorias…) y dan XP.
- Muestran descripción, progreso, recompensa, estado y cuándo se renuevan (medianoche local / lunes 00:00 local). Sin penalizaciones.
- **Limitación documentada:** usan la fecha y hora **del dispositivo**. No hay servidor que la compruebe. Atrasar el reloj no da retos nuevos (un periodo no retrocede), pero adelantarlo puede adelantar la renovación. Es aceptable porque sólo dan XP y cosméticos, sin ventaja competitiva.

## Logros (`src/meta/achievements.ts`)
38 logros permanentes, cada uno comprobable con eventos reales (contadores en `progress.counters`, perfil, maestría). Tienen nombre, descripción, ícono, bloqueado/desbloqueado, progreso, fecha y XP. Los avisos aparecen **sólo en la pantalla de resultados** (nunca interrumpen el combate).

## Cosméticos (`src/meta/cosmetics.ts`)
48 en total, basados en datos: 12 avatares, 7 marcos, 12 títulos, 6 insignias, 4 anillos de suelo, 4 tonos de azul para el equipo del jugador, 3 efectos de victoria. Se desbloquean por nivel, victorias, rango, maestría o logros. **No cambian estadísticas, sin dinero real ni cajas sorpresa.** El tono/anillo del jugador sólo cambia el color del propio equipo; el rival conserva siempre el rojo.

## Jugador azul / enemigo rojo (incluso en espejo)
- Recoloración **selectiva** por clase en WebGL (`src/game/teams.ts`): un shader sólo cambia el matiz de las zonas «de equipo» (capa, plumas, telas…); el resto del sprite no se toca. En WebGL no disponible se cae al sistema de anillos/marcas.
- Anillo de suelo: azul **continuo** + ▼ «TÚ» para el jugador; rojo **discontinuo** + ◆ «IA» para el rival; la barra de vida lleva subrayado del color del equipo. No dependen sólo del color (forma + texto). Con «Indicadores de equipo más grandes» (Accesibilidad) se agrandan.
- `TeamId` y `team` por luchador preparan 2 vs 2. Verificado con píxeles reales en los 6 espejos y 4 cruces: `tests/browser/teams.py`.

## Almacenamiento (`src/meta/profile.ts`, `progress.ts`, `backup.ts`)
| Clave | Contenido |
|---|---|
| `arenaLegends.profile.v3` | partidas, puntos, rachas, historial (tope 100), por clase/dificultad/arena |
| `arenaLegends.progress.v1` | nombre, XP, maestría, logros, cosméticos, desafíos, tutorial |
| `arenaLegends.settings.v1` | idioma, audio, gráficos, controles, accesibilidad |
| `arenaLegends.pending.v1` | clasificatoria en curso |
| `*.bak` / `*.corrupt` | copia de la versión anterior / dato ilegible apartado |

- **Versionado y migración:** perfil v1 (v0.3) y v2 (v0.5) se migran a v3 **sin borrar** las claves viejas; las estadísticas acumuladas se conservan.
- **Recuperación:** si un dato está dañado se usa la copia `.bak`; si tampoco sirve se arranca con valores seguros (el juego nunca se queda cargando). Todo valor leído se sanea (rangos, tipos, topes).
- **Historial:** máximo 100 partidas; las estadísticas acumuladas no se pierden al recortarlo.
- **Copia de seguridad:** Ajustes → Datos → exportar (archivo `.json` con perfil, progreso y ajustes, con una suma de verificación) / importar (se valida el formato y se pide confirmación antes de reemplazar) / borrar todo (pide confirmación explícita).
- **Aviso honesto:** el progreso vive **sólo en este navegador de este dispositivo**. Se puede perder si borrás los datos del navegador, cambiás de dispositivo/navegador o jugás en modo privado. **No hay sincronización entre dispositivos**; exportá una copia para conservarlo.

## Preparación para multijugador (sin servidor)
No se construyó nada en línea. Lo que quedó separado para el futuro: identidad del jugador (`progress.name`, avatar, título) distinta de la identidad del luchador (`ClassId`), equipos (`TeamId`), datos competitivos (`Profile.points`), resultado de partida (`MatchSummary` en `src/meta/types.ts`, el único contrato entre combate y progreso), recompensas (`Report`) y textos traducidos (`src/i18n/`). Un futuro servidor podría recibir `MatchSummary` y devolver `Report` sin tocar la simulación.
