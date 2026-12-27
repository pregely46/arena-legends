"""Tira de cuadros de animaciones de un luchador a partir de los atlas (base + capas), para decidir gestos sin abrir el juego.
Uso: python3 -I tools/capture/tira_animaciones.py <clase> <dir 0-7> <salida.png> <anim1,anim2,..> [capas=cape.red,main.sword,off.round]"""
import sys, json, os
from PIL import Image
R = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'assets', 'sprites')
cls, d, out, anims = sys.argv[1], int(sys.argv[2]), sys.argv[3], sys.argv[4].split(',')
layers = (sys.argv[5] if len(sys.argv) > 5 else '').split(',') if (len(sys.argv) > 5 and sys.argv[5]) else []
def pack(path):
    m = json.load(open(os.path.join(path, 'manifest.json'))); at = [Image.open(os.path.join(path, a)).convert('RGBA') for a in m['atlases']]; return m, at
def cut(m, at, name):
    f = m['frames'].get(name)
    if not f: return None
    t, x, y, w, h, ox, oy = f; return at[t].crop((x, y, x + w, y + h)), ox, oy
base = pack(os.path.join(R, cls)); lay = [pack(os.path.join(R, cls, 'layers', l)) for l in layers]
order = sorted(range(len(lay)), key=lambda i: lay[i][0].get('order', 0))
rows = []
for a in anims:
    n = base[0]['anims'][a]['frames']; row = Image.new('RGBA', (n * 150, 170), (70, 70, 80, 255))
    for i in range(n):
        name = f'{a}/{d}/{i}'; cell = Image.new('RGBA', (224, 224), (0, 0, 0, 0))
        for (m, at) in [base] + [lay[j] for j in order]:
            c = cut(m, at, name)
            if c: cell.alpha_composite(c[0], (c[1], c[2]))
        cell = cell.crop((36, 40, 186, 210)); row.alpha_composite(cell, (i * 150, 0))
    rows.append(row)
W = max(r.width for r in rows); sheet = Image.new('RGBA', (W, 170 * len(rows)), (70, 70, 80, 255))
for i, r in enumerate(rows): sheet.alpha_composite(r, (0, i * 170))
sheet.convert('RGB').save(out); print('ok', sheet.size, anims, 'dir', d)
