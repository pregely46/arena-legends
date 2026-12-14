# CHANGELOG

## v0.4 — 2026-12-14 · Transformación artística, jugabilidad y calidad comercial
### Arte (etapas A–D)
- **Personajes 3D convertidos a sprites 2D de 8 direcciones**: Caballero (espada + escudo) y Mago (bastón + libro de hechizos) de KayKit (CC0). El juego sigue siendo Phaser 3 + TypeScript en 2D; three.js sólo se usa en herramientas de generación.
- **Pipeline reutilizable** (`tools/sprites/`): modelo → animación → 8 direcciones → cuadros transparentes recortados → atlas WebP → manifiesto → Phaser. Guerrero 768 cuadros, Mago 720. Alternativa Blender incluida **sin probar**. Documentado en `docs/SPRITE_PIPELINE.md`.
- `AtlasSkin` (nueva máscara por defecto): animación sincronizada con la simulación (cuadro de impacto = instante del golpe), prioridades, histéresis de dirección, sin correr de espaldas, anclaje estable de pies, estela de espada y destello del bastón en la punta real, auras de estados.
- Retratos de HUD/selección: busto real del modelo. Menú: vista previa con los modelos nuevos.
- Arena: suelo de arena clara con reborde de piedra (contraste con el Caballero).
- Arquitectura de clases futuras preparada (Asesino, Asesino encapsulado, Bárbaro, Arquero) — **sin agregar ninguna jugable**.
### Jugabilidad / IA / equilibrio (etapa E)
- Se investigó primero por qué el Guerrero perdía: perseguía una posición vieja del Mago y chocaba con columnas. Nuevo `src/sim/nav.ts` (campo de distancias por rejilla alrededor de las columnas) + persecución con intercepción; perfiles de IA con `track`, `chase`, `comboChance`. Sin trampas (sólo usa lo que ve).
- Resultados reproducibles antes/después en `docs/BALANCE_RESULTS_v0.4.txt`.
- Tolerancia de 70 ms al soltar diagonales con el teclado (`src/game/inputGrace.ts`): la orientación ya no queda en un lado cardinal.
### Móvil (etapa F)
- Joystick: el centro es el punto exacto del toque (sin corrimiento hacia adentro en el borde); tocar sin mover no mueve al personaje. Cancelaciones del sistema (`touchcancel`/`pointercancel`/cambio de orientación) sueltan los controles.
- Modo de diagnóstico táctil (apagado por defecto) en Configuración.
- Preparación Capacitor/Google Play documentada (no se compiló ni publicó nada): `docs/ANDROID_CAPACITOR.md`.
### Pruebas y documentación (etapa G)
- Unitarias: 129 (122 anteriores + inputGrace 4 + navegación 3). Navegador: keyboard 30, extremes 24, skin 11, ranked 23, touch 45, sprites 52.
- Licencias: KayKit y Benchmoth conservadas en `licenses/`; `ASSET_LICENSES.md` y `THIRD_PARTY_LICENSES.txt` actualizados.
### Lo que NO se hizo (ver KNOWN_ISSUES.md)
Rediseño completo de menús/estadísticas/ajustes, coliseo reconstruido, música nueva, FPS reales en dispositivo, prueba táctil en celular real, clase nueva jugable.

## v0.3 — 2026-12-14
(Sin cambios respecto de la versión anterior de este archivo: arte procedural detrás de `CharacterSkin`, equilibrio, clasificatoria, táctil. Ver el historial git: etiqueta `v0.3`.)
