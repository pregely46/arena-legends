# Auditoría técnica de KayKit para personalización (v0.7)

**Pregunta:** ¿alcanzan los modelos KayKit Adventurers 2.0 (CC0) que ya usamos para ofrecer apariencias, armas y equipamiento *reales* (no sólo cambios de color), sin reconstruir el sistema gráfico (Phaser + sprites pre-renderizados de 8 direcciones) y sin migrar a 3D en tiempo real?

**Respuesta corta: sí, alcanza. No hizo falta buscar otro paquete de arte** (por eso esta auditoría no propone alternativas externas ni enlaces: no se descargó, compró ni evaluó nada que no fuera CC0 ya incluido en el repositorio). Si en el futuro se quisieran siluetas totalmente nuevas (otra raza, otro tamaño), KayKit sí sería insuficiente y habría que evaluar otras fuentes CC0/MIT; hoy no es necesario.

## 1. Qué se auditó
Los seis modelos GLB de `assets-src/` (Knight, Mage, Rogue_Hooded, Ranger, Barbarian, Rogue), sus piezas de arma/escudo y el rig compartido.

| Hallazgo | Consecuencia para el juego |
|---|---|
| Todos los personajes comparten **un rig de 23 huesos** y las mismas animaciones (Character Animations 1.1). | Cualquier pieza se puede montar en cualquier clase *por nombre de hueso* sin retarget. Ya se usa: el Bárbaro puede llevar la capa del Caballero (`cape.warlord`). |
| Cada personaje es **modular**: mallas separadas `Body`, `Head`, `Arm_L/R`, `Leg_L/R` y piezas opcionales (`Cape`, `Helmet`, `Hat`, `Mask`, `Hood`, `Quiver`, `BearHat`). | Se puede hornear el cuerpo sin capa/carcaj/armas y las piezas por separado. |
| Armas y escudos son **glTF independientes** (espada, hacha, daga, arco, ballesta, bastón, varita, libro abierto/cerrado, escudo redondo/insignia, bomba de humo…). | Variantes de **forma** reales (no sólo de color) a costo de un atlas pequeño por variante. |
| Un solo material con **textura de paleta** por modelo. | Las variantes de **color** se logran con un recoloreo por tono/saturación/valor (en GPU), sin atlas nuevos. |
| La textura de la piel y la de la tela comparten matices con el metal en algunas clases (Mago, Arquero). | Límite: el recoloreo del cuerpo es por reglas de rango HSV; en el Mago y el Arquero sólo se recolorean zonas seguras (gemas, cuero, sombrero), no la piel. |

## 2. Arquitectura elegida (híbrida)
1. **Cuerpo horneado una vez por clase** con su casco/gorro/capucha/máscara/gorro de oso, **sin** capa, carcaj ni armas.
2. **Capas horneadas aparte** (capa, carcaj, arma principal, mano secundaria) con el mismo encuadre, ancla, 8 direcciones y animaciones que el cuerpo. Para que cada capa traiga *exactamente* los píxeles visibles, el cuerpo se renderiza como oclusor de profundidad (sin color) al hornear la capa.
3. **Composición en el juego:** cuerpo + capas dibujadas encima (orden `order`; en direcciones traseras N/NE/NO, `backOrder`). La simulación no cambia: la punta del arma y la mano para los efectos salen del manifiesto del cuerpo.
4. **Variantes de color** = recoloreo por GPU (uniformes del shader de equipo, `src/game/teams.ts`), protegiendo la banda del color de equipo en el cuerpo. Las capas teñidas por una apariencia no llevan color de equipo (la identificación del equipo se asegura con el anillo, el marcador y la barra: ver `docs/PROGRESION_V06.md`).
5. **Vistas previas** (tarjetas, retratos del HUD y de resultados): se componen en un lienzo 2D con los mismos atlas y la misma regla de color en CPU (`src/game/lookArt.ts`, `src/game/recolor.ts`).

Evidencia de fidelidad (Guerrero, comparación pixel a pixel contra el render completo): la composición difiere sólo en los bordes con antialiasing (≈4–9 % de píxeles con más de 60 niveles de diferencia). Comprobaciones visuales de las seis clases con todas sus variantes: capturas en `docs/screenshots_v0.7/`.

## 3. Qué se pudo hacer (y qué no)
| Pedido | Estado |
|---|---|
| Apariencias completas distintas por clase (≥ 3 + la original) | **Hecho**: 3 de tienda + 1 de maestría por clase + la original (30 apariencias en el catálogo, 6 de ellas «original»). Son combinaciones de recoloreo del cuerpo + capas distintas, no un simple tinte global. |
| Armas cosméticas (≥ 2 extra por clase) | **Hecho**: 3 de tienda + 1 de maestría por clase (hacha, espada de dos manos, varita, ballesta, daga, etc.), bien ubicadas en 8 direcciones y animaciones. |
| Equipamiento modular | **Hecho para** capa, mano secundaria (escudo/libro/daga) y carcaj. **No** se ofrecen cascos/pecheras intercambiables: el casco forma parte del cuerpo horneado y separarlo exigiría hornear cada combinación o un cuerpo sin cabeza por clase (no se hizo para no inflar los atlas). |
| Poses/animaciones nuevas por objeto | **No hecho**: las animaciones son las de KayKit. Las «celebraciones» son efectos visuales de la pantalla de victoria, no poses nuevas. |
| Cambio de silueta/tamaño | **No hecho** (fuera de alcance de KayKit y de las reglas del proyecto: la hitbox y la sincronía con la simulación no deben cambiar). |

## 4. Costos medidos (v0.6 → v0.7)
Ver `docs/V06_VS_V07.md` (tamaño del HTML, carga, memoria, CPU por cuadro). Resumen: los sprites pasan de ≈12,4 MB a ≈19 MB en disco; la memoria de texturas por clase sube porque el cuerpo y las capas son atlas distintos, y las capas no usadas se descargan.

## 5. Licencias
Todo el arte nuevo deriva de modelos KayKit (CC0) renderizados por este proyecto; no se incorporó ningún recurso de juegos comerciales ni de pago. Registro en `ASSET_LICENSES.md`.
