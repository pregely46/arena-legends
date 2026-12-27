# Arquitectura futura v0.11 — temporadas y ranking (SÓLO DOCUMENTO)

**Estado: propuesta. No hay nada implementado.** No se crearon tablas, endpoints, chat, presencia ni migraciones, y esta entrega (v0.10.1) no depende de nada de esto. Presupuesto: USD 0 (sólo planes gratuitos de Render y Supabase ya autorizados).

## Principios
1. **El servidor manda.** Una temporada se calcula con partidas que el servidor autoritativo (`server/`) ya resolvió; el cliente nunca informa un resultado de ranking.
2. **Recompensas sólo cosméticas.** Sin ventaja de juego, sin monetización, sin compras. Los cosméticos de temporada usan el sistema de ítems existente (`src/shop`, tabla de inventario online).
3. **Aditivo y reversible.** Todo lo nuevo en migraciones nuevas (`supabase/migrations/…`), sin alterar tablas existentes; apagable con una bandera de configuración del servidor.
4. **Reglas de equilibrio intactas.** Las temporadas no cambian estadísticas ni reglas de la simulación.

## Piezas propuestas (a validar con el dueño antes de escribir código)
| Pieza | Descripción | Riesgo |
|---|---|---|
| `seasons` | id, nombre, inicio, fin, estado. Una activa a la vez. | bajo |
| `season_ratings` | (temporada, jugador) → Elo y partidas de esa temporada; el Elo global no se toca. | medio: consistencia con el Elo vigente |
| Cierre de temporada | tarea del servidor (idempotente) que fija posiciones y otorga cosméticos **una sola vez** (clave de idempotencia por jugador y temporada, igual que las recompensas actuales). | medio: doble entrega si falla a mitad |
| Lectura de ranking | consulta paginada con RLS de sólo lectura; el cliente muestra, no calcula. | bajo |
| Recompensas | catálogo de cosméticos de temporada en `shopItems` (texto en 6 idiomas). | bajo |

## Fuera de alcance explícito
Chat, presencia/«en línea», amistades nuevas, torneos, apuestas de cualquier tipo, publicidad y analítica.

## Antes de implementar (preguntas para el dueño)
- ¿Duración de la temporada y qué pasa con quien juega poco (mínimo de partidas)?
- ¿Qué cosméticos y de qué rareza? Todos deben poder verse en combate sin cambiar hitboxes.
- ¿Se reinicia el Elo de temporada o se hereda parcialmente?

## Cómo se probaría
Pruebas de base (`tests/db/run.sh`) para migraciones y políticas, `tests/db/accounts.e2e.ts` con el cierre de temporada, y navegador (`tests/browser/accounts.py`) para la pantalla de ranking. Nada de esto se ejecutó: es un plan.
