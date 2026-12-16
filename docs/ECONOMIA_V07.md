# Economía, tienda y personalización (v0.7)

> **Principio de diseño:** pagar permite *personalizar*, nunca aumenta las posibilidades de ganar. Ningún objeto cambia daño, velocidad, vida, alcance, colisiones ni habilidades: `src/sim/` no importa nada de `src/shop/` (lo verifica `tests/shop.test.ts`) y `tests/browser/shop.py` compara las cifras del combate con y sin equipamiento.

## 1. Monedas
| Moneda | Cómo se gana | Se usa para |
|---|---|---|
| **Monedas de Arena** | Partidas, desafíos, logros, niveles, rangos, maestría (tabla abajo) | Casi todo el catálogo |
| **Gemas de Arena** | **Sólo hitos:** ascensos a Oro/Platino/Diamante/Maestro/Leyenda (5/10/15/25/50), cada 10 niveles (5), maestría 10 y 20 (5/10) y logros difíciles (5) | Objetos legendarios (p. ej. «Lluvia de oro», 60 gemas) |

No hay compra con dinero real, ni botones de pago, ni cajas de botín, ni mecánicas de presión (sin temporizadores, sin ofertas que expiran). Los precios son los mostrados, siempre.

| Fuente | Monedas |
|---|---|
| Partida rápida (dificultad normal) | victoria 40 · derrota 15 · empate 20 |
| Clasificatoria | victoria 60 · derrota 20 |
| Multiplicador por dificultad | fácil ×0,75 · normal ×1 · difícil ×1,1 |
| Reto diario | 75–150 (según su XP) |
| Reto semanal | 300–600 |
| Logro | 50–500 (según su XP) |
| Subir de nivel | 100 |
| Ascenso de rango | 150 (+ gemas arriba) |
| Hito de maestría | 60 |
| **Sin monedas** | entrenamiento · abandono voluntario · partidas de menos de 20 s |

Regalo inicial: **500 monedas** (jugadores nuevos y, una sola vez, quienes vienen de v0.6, que además reciben retroactivamente lo ya ganado: niveles, logros, rangos y maestría).

**Contra el abuso:** cada recompensa lleva un id determinista (`match:<id>`, `level:<n>`, `rank:<i>`, `ach:<id>`, `chal:<ámbito>:<periodo>:<id>`, `mastery:<clase>:<n>`, `item:<id>`, `starter`, `retro:v07`) guardado en `claimed`: recargar, reintentar o reiniciar la partida no paga dos veces. Las partidas muy cortas y los abandonos no pagan. Las compras llevan un id de operación (`ops`): tocar dos veces «Comprar» no cobra dos veces.

## 2. Rarezas (sólo prestigio)
| Rareza | Color | Rombos | Rango de precio (monedas) |
|---|---|---|---|
| Común | gris | ◆ | 150–300 |
| Poco común | verde | ◆◆ | 400–750 |
| Raro | azul | ◆◆◆ | 1000–1500 |
| Épico | violeta | ◆◆◆◆ | 2000–3500 |
| Legendario | dorado | ◆◆◆◆◆ | 5000–8000 o gemas |

La rareza se distingue además del color por el **número de rombos**, el **grosor del borde** y los **clavos de la esquina** (no depende sólo del color). `tests/shop.test.ts` verifica que cada precio caiga en la banda de su rareza.

## 3. Catálogo (92 objetos)
Definido por datos en `src/shop/catalogData.ts` (por clase) y `src/shop/catalogCommon.ts` (identidad y presentación). Cada objeto: `id`, categoría, rareza, forma de obtenerlo (`starter` / `shop` con precio y moneda / `reward` con condición), clase compatible, casilla de equipamiento, recursos gráficos (capas y recoloreos), licencia y disponibilidad. Añadir contenido = una entrada de datos + su nombre `item.<id>` en 6 idiomas; no hay que tocar el motor.

| Categoría | Objetos |
|---|---|
| Apariencias | 30 (6 originales + 3 de tienda + 1 de maestría por clase) |
| Armas | 24 (3 de tienda + 1 de maestría por clase) |
| Equipamiento (capa, mano secundaria, carcaj) | 19 |
| Efectos visuales (anillos de equipo) | 3 |
| Celebraciones de victoria | 3 (confeti, fuegos artificiales, lluvia de oro) |
| Avatares / Marcos / Títulos | 4 / 4 / 5 |

- **Objetos de maestría** (`look_<clase>_champion`, `wp_<clase>_mastery`): no se compran; se entregan al alcanzar la maestría 10 / 5 de esa clase y **se conservan** aunque después cambie algo (se guardan en el inventario).
- **Los títulos de prestigio competitivo** (campeón, leyenda…) **no se pueden comprar**; siguen siendo sólo por rango.
- La apariencia original de cada clase es de todos desde el principio y siempre se puede restaurar.

## 4. Flujo de compra
Detalle → «Comprar» → confirmación (el foco empieza en *Cancelar*) → validación (no poseído, saldo suficiente, disponible) → descuento + alta en el inventario → guardado → animación de adquisición → oferta de equiparlo. Si falta saldo se muestra *cuánto* falta y cómo conseguirlo, sin abrir la confirmación. **Si el guardado falla, la compra se deshace** (nunca se pierden monedas sin recibir el objeto). Los saldos nunca son negativos.

## 5. Almacenamiento, migración y seguridad
- Estado propio versionado en `arenaLegends.shop.v1` (+ copia `.bak` y `.corrupt` ante datos dañados); la progresión de v0.6 (`profile.v3`, `progress.v1`) **no se toca**. Los saldos y el inventario se **sanean** al cargar (ids inexistentes, equipamiento de otra clase, números negativos…).
- La copia de seguridad (Ajustes → Datos) ahora incluye la tienda; importar una copia vieja (sin tienda) conserva la tienda actual. «Borrar todo» también reinicia la tienda (el texto de confirmación lo avisa).
- ⚠ **El almacenamiento local es editable por el jugador. Esto NO es una economía segura**: sirve para personalizar sin conexión. Mientras no exista servidor, no debe usarse para nada con valor real.

## 6. Preparado para un servidor (no implementado)
La interfaz usa sólo `ShopService` (`src/shop/service.ts`): `state()`, `catalog()`, `item()`, `buy(itemId, opId)`, `equip`, `unequip`, `restore`. Hoy la implementa `LocalShopService`; mañana puede hacerlo un cliente que valide compras, saldos y recompensas en un servidor. Las operaciones ya son idempotentes por `opId` y devuelven resultados tipados. **No hay cuentas, pagos, servidores ni verificación criptográfica**: no se simuló seguridad.

## 7. Monetización futura (sólo conceptual, no implementada)
Si algún día se monetizara, valdrían estas reglas de diseño: venta únicamente de contenido cosmético (apariencias, armas visuales, efectos), precios transparentes, ningún objeto con ventaja de combate, ninguna caja de botín, y todo lo que se pueda comprar debe poder conseguirse jugando (salvo ediciones puramente decorativas). Requeriría un servidor que valide las compras y un proveedor de pagos; nada de eso existe ni se contrató.
