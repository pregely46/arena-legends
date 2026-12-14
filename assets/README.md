# assets/

- `sprites/<clase>/` — **generados** por `tools/sprites/bake_char.py` a partir de los modelos KayKit (CC0): `atlas_N.webp`, `manifest.json`, `portrait.webp`. Son los que `scripts/build.cjs` incrusta en el HTML. Ver `docs/SPRITE_PIPELINE.md`.
- Los originales (GLB, glTF, texturas, animaciones) están en `../assets-src/` y **no** se distribuyen dentro del juego.
- Licencias: `../licenses/` y `../ASSET_LICENSES.md`.

Para usar un paquete de hojas de sprites externo del tipo anterior (una fila por animación, sólo mirando a la derecha) sigue existiendo `SpriteSkin` (`src/game/skin.ts`, `skinMode.kind = 'sprites'`); `tests/browser/skin.py` valida ese mecanismo con una hoja sintética. El camino por defecto de v0.4 es `AtlasSkin` (8 direcciones reales, sin espejos).
