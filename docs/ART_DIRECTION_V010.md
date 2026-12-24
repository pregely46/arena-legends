# Dirección de arte v0.10 — «Coliseo al atardecer»

**Identidad propia** (sin marcas ni interfaces de terceros): tridente de la arena sobre estandartes carmesí, piedra cálida, cielo de atardecer violeta-naranja, ámbar como único color de acción.

## Tokens (`TOK` en `src/game/ui.ts`)
| Token | Valor | Uso |
|---|---|---|
| `ink` / `surface` / `surface2` | `#0a0608` / paneles oscuros translúcidos | fondos de paneles y botones secundarios |
| `amber` `0xf0b23c` / `amberL` | ámbar / ámbar claro | acción primaria, foco, pestaña activa |
| `cream` / `muted` | texto principal / secundario | jerarquía de lectura |
| `you` `#39b8ff` / `foe` `#ff5d4a` | azul / rojo | jugador y rival (igual que en combate) |
| `ok` / `bad` + colores de rareza | verde / rojo / común→legendario | estados y tienda |

## Componentes
- **Botón primario:** ámbar biselado con texto oscuro (una acción dominante por pantalla); **secundario:** superficie oscura con borde fino; el foco de teclado es un anillo blanco (accesibilidad sin color).
- **Panel:** oscuro translúcido con borde bronce fino. **Cabecera común** (`header`): flecha ←, marca, título; **saldo** (`wallet`) en el borde derecho.
- **Fondo:** `hall` (patio con arcos, público, torres, estandartes, braseros, suelo en perspectiva), `hall_armory` (armería) y `hall_dim` (desenfocado, ajustes). Todo en Canvas 2D (`src/game/hallArt.ts`), 3 texturas 1280×720 generadas al arrancar.
- **Luchador del lobby/luchadores:** renders 3D del propio pipeline (`assets/heroes/*.webp`, ≈10–15 KB c/u, celda 640) sin capas de equipo; si el jugador tiene una apariencia equipada se usa el sprite animado en vivo para no mentir.

## Límites conocidos
Ilustración procedural (más plana que un mockup pintado); sin partículas avanzadas; contraste no medido con herramienta.
