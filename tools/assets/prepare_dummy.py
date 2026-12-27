#!/usr/bin/env python3
"""Convierte las 8 vistas del muñeco de entrenamiento del PACK 08 (224x224, pivote (112,192.64), 56 px/unidad, cámara 22°) en un atlas WebP.

  python3 -I tools/assets/prepare_dummy.py <carpeta con dummy_N.png ... dummy_NW.png>

Escribe assets/dummy/dummy.webp (8 celdas de 224 px en una fila, en el orden N, NE, E, SE, S, SW, W, NW como los atlas de luchadores) y dummy.json.
Sólo es presentación: la vida, la hitbox y el daño del muñeco no dependen de este arte. Los PNG fuente no se versionan.
"""
import json, os, sys
from PIL import Image
DIRS = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW']
src = sys.argv[1]; ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..')
cell = 224; atlas = Image.new('RGBA', (cell * 8, cell), (0, 0, 0, 0))
for i, d in enumerate(DIRS):
    im = Image.open(os.path.join(src, f'dummy_{d}.png')).convert('RGBA')
    assert im.size == (cell, cell), (d, im.size)
    atlas.alpha_composite(im, (i * cell, 0))
out = os.path.join(ROOT, 'assets', 'dummy'); os.makedirs(out, exist_ok=True)
atlas.save(os.path.join(out, 'dummy.webp'), 'WEBP', quality=88, alpha_quality=95, method=6)
json.dump({'cell': cell, 'anchor': [112, 192.64], 'frames': {d: [i * cell, 0, cell, cell] for i, d in enumerate(DIRS)}}, open(os.path.join(out, 'dummy.json'), 'w'), indent=1)
print('assets/dummy/dummy.webp', os.path.getsize(os.path.join(out, 'dummy.webp')) // 1024, 'KB')
