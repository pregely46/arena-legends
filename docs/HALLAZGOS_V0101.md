# Hallazgos v0.10.1 (registro; no son cambios de la entrega)

Regla de la entrega: **no se toca** simulación, IA, red, servidor, economía ni cuentas. Lo que se encuentra ahí se registra acá y no se corrige.

## H-01 · Corridas atípicas junto a columnas (Ruinas) — separación render / simulación / red

| Capa | Resultado | Evidencia |
|---|---|---|
| **Red (rival online)** | Es el origen documentado. El filtro visual del rival (`src/net/viewfilter.ts`) produce más saltos espurios en Ruinas por el rodeo de columnas: 15 % de cuadros con salto en la variante A, contra 2–5 % con B/C. Ya está mitigado desde v0.8.7/8 y no se toca. | `docs/FLUIDEZ_V08_7.md`, `docs/FLUIDEZ_V08_8.md` §columnas |
| **Render** | Dibuja la posición que entrega la simulación (o el filtro del rival); no tiene lógica propia de colisión. Las capas de arena no modifican la geometría (sale de `ARENAS`). Sin hallazgos nuevos. | `docs/COMBATE_V010.md`, `arenaLayers.ts` |
| **Simulación (sin gráficos)** | Con `npx tsx tests/stuck_columns.ts 60 normal` (IA contra IA, semillas fijas, 3 arenas) aparecen **ventanas aisladas** de 1,2 s en las que la IA ordena moverse sin pausa y el luchador casi no se desplaza: 8 en el Coliseo, 12 en Ruinas y 7 en el Santuario en ≈165 000 cuadros por arena. Ocurren en las **tres** arenas (también donde no hay columnas cerca), a 40–70 px del borde de una columna (sin tocarla) y a más de 220 px del rival, tras haber sido ralentizado por el Mago. No son oscilaciones de la IA (la orden es constante). | salida del script (abajo) |

**Qué no se sabe:** la causa exacta de esas ventanas. El estado volcado muestra la velocidad real muy por debajo de la esperada para esa orden y esa ralentización; no se encontró un obstáculo ni una regla que lo explique, y entenderlo exige entrar en `match.ts`/`ai.ts`, que quedan fuera de esta entrega. **No se afirma que sea un defecto**: puede ser una interacción prevista de ralentización/inmunidad a control que no se midió bien. **Propuesta:** una tarea aparte, con permiso explícito para tocar la simulación, que primero reproduzca un caso en una prueba unitaria.

Salida de referencia (reproducible):
```
npx tsx tests/stuck_columns.ts 60 normal
coliseum   partidas 60 · cuadros 165641 · bloqueos 8  · ventanas oscilando 80
ruins      partidas 60 · cuadros 166108 · bloqueos 12 · ventanas oscilando 83
sanctuary  partidas 60 · cuadros 168985 · bloqueos 7  · ventanas oscilando 235
```
(«oscilando» = la IA recorre camino pero no avanza; es comportamiento de IA, no bloqueo.)

## H-02 · Ambiente sonoro: ausente hasta v0.10.0
`docs/AUDIO_V010.md` dejaba la capa de ambiente en silencio por falta de recursos. Se resolvió **sin archivos nuevos**: ver `docs/AUDIO_V0101.md`.

## H-03 · Texto de lanzamiento tapaba la etiqueta TÚ/IA
Corregido (sólo presentación, `hud.ts`), con prueba `tests/browser/cast_label.py`.

## H-04 · Hoja de contacto de efectos (6 luchadores × 6 habilidades × 3 arenas)
Sin defecto de legibilidad concreto sobre ninguna arena: no se modificó `vfx.ts`. Los efectos oscuros (humo del Asesino y del Arquero) se leen bien sobre las tres arenas; sobre el hielo del Santuario los efectos fríos del Mago tienen menos contraste que sobre piedra, pero siguen visibles. **Decisión:** no cambiar; no hay hipótesis que una iteración pueda confirmar sin una persona mirando.
