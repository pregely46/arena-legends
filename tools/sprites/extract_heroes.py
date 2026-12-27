#!/usr/bin/env python3 -I
"""Extrae los renders de presentación (v0.10) de cada luchador: un fotograma de reposo en alta resolución (celda 640) para el lobby,
la selección y la tienda. NO viajan en atlas de combate. Uso (después de hornear con celda 640 en una carpeta temporal, ver docs/ART_DIRECTION_V010.md):
  python3 -I tools/sprites/extract_heroes.py <carpeta_con_clases_horneadas> [--dir 3] [--frame 0]
Escribe assets/heroes/<clase>.webp (recortado, WebP con alfa) y assets/heroes/heroes.json con el ancla de los pies."""
import argparse, json, os, sys
from PIL import Image
ap = argparse.ArgumentParser(); ap.add_argument('src'); ap.add_argument('--dir', type=int, default=3); ap.add_argument('--frame', type=int, default=0)
a = ap.parse_args()
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..')
out = os.path.join(ROOT, 'assets', 'heroes'); os.makedirs(out, exist_ok=True)
meta = {}
for cls in ['warrior', 'mage', 'assassin', 'archer', 'barbarian', 'rogue']:
    d = os.path.join(a.src, cls); m = json.load(open(os.path.join(d, 'manifest.json')))
    at, x, y, w, h, ox, oy = m['frames'][f'idle/{a.dir}/{a.frame}']
    atl = Image.open(os.path.join(d, f'atlas_{at}.webp')).convert('RGBA')
    im = atl.crop((x, y, x + w, y + h))
    im.save(os.path.join(out, f'{cls}.webp'), quality=88, method=6)
    meta[cls] = dict(w=w, h=h, ax=round(m['anchor'][0] - ox, 1), ay=round(m['anchor'][1] - oy, 1), bytes=os.path.getsize(os.path.join(out, f'{cls}.webp')))
    print(cls, meta[cls])
json.dump(meta, open(os.path.join(out, 'heroes.json'), 'w'), indent=1)
