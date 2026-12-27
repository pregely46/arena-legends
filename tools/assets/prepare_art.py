#!/usr/bin/env python3
"""Prepara el arte externo (paquetes de ChatGPT, v0.10) para el juego: valida medidas/nombres/alfa contra el código y escribe los WebP optimizados.

Uso:  python3 -I tools/assets/prepare_art.py <carpeta con los paquetes descomprimidos: p01_FONDOS, p02_..., p05_...>
Entrada: PNG «master» (NO se versionan). Salida (sí se versiona; es lo único que viaja en el juego):
  assets/ui/bg/<id>.webp            fondos 1720×720 (q82)
  assets/ui/icons/icons.webp+json   atlas de 37 íconos de habilidad (celdas de 128, 8 columnas)
  assets/ui/ranks/ranks.webp+json   atlas de 8 insignias (celdas de 256, 4 columnas)
  assets/ui/portraits/<clase>.webp  retratos 192×192 opacos (se recortan en hexágono por código)
  assets/heroes/art/<id>.webp+art.json  héroes clásicos (hero_<clase>) y apariencias (look_<id>), recortados al contenido
  assets/shop/<id>.webp+shop.json   arte de ítems de tienda, recortado al contenido
Los PNG fuente no se tocan; el script jamás ejecuta nada de los paquetes (sólo lee imágenes con Pillow)."""
import glob, json, os, sys
from PIL import Image

SRC = sys.argv[1]
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
errors, report = [], {}

def fail(msg): errors.append(msg); print('ERROR', msg)
def pngs(pat): return sorted(glob.glob(os.path.join(SRC, pat), recursive=True))
def save(im, path, q, **kw):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    im.save(path, 'WEBP', quality=q, method=6, **kw)
    return os.path.getsize(path)
def bbox_alpha(im, thr=8):
    a = im.getchannel('A').point(lambda v: 255 if v > thr else 0)
    return a.getbbox()

# ---- ids reales del código (los exporta tests/… vía tsx; si no hay, se usan los de inventario)
ids = json.load(open(os.path.join(ROOT, 'tools', 'assets', 'ids.json')))

# ---- fondos
for f in pngs('p01*/assets/ui/bg/*.png'):
    im = Image.open(f); n = os.path.basename(f)[:-4]
    if im.size != (1720, 720) or im.mode != 'RGB': fail(f'{n}: debe ser RGB 1720×720 (es {im.mode} {im.size})'); continue
    report['bg/' + n] = save(im, os.path.join(ROOT, 'assets/ui/bg', n + '.webp'), 82)

# ---- íconos de habilidad (128×128 opacos) → un atlas
icons = sorted(ids['icons'])
cell, cols = 128, 8
sheet = Image.new('RGBA', (cols * cell, ((len(icons) + cols - 1) // cols) * cell), (0, 0, 0, 0)); pos = {}
for i, ic in enumerate(icons):
    f = os.path.join(SRC, glob.glob(os.path.join(SRC, 'p02*'))[0], 'assets/ui/abilities', f'ab_{ic}.png')
    if not os.path.exists(f): fail(f'falta ab_{ic}.png'); continue
    im = Image.open(f).convert('RGBA')
    if im.size != (128, 128): fail(f'ab_{ic}: debe medir 128×128'); continue
    if im.getchannel('A').getextrema()[0] != 255: fail(f'ab_{ic}: debe ser opaco')
    x, y = (i % cols) * cell, (i // cols) * cell; sheet.paste(im, (x, y)); pos[ic] = [x, y]
os.makedirs(os.path.join(ROOT, 'assets/ui/icons'), exist_ok=True)
report['icons.webp'] = save(sheet, os.path.join(ROOT, 'assets/ui/icons/icons.webp'), 88)
json.dump({'cell': cell, 'w': sheet.width, 'h': sheet.height, 'icons': pos}, open(os.path.join(ROOT, 'assets/ui/icons/icons.json'), 'w'), indent=1)

# ---- insignias de rango (256×256 con alfa) → un atlas
ranks = ids['ranks'] + ['unranked']; rc, rcols = 256, 4
rs = Image.new('RGBA', (rcols * rc, ((len(ranks) + rcols - 1) // rcols) * rc), (0, 0, 0, 0)); rpos = {}
for i, r in enumerate(ranks):
    f = os.path.join(glob.glob(os.path.join(SRC, 'p02*'))[0], 'assets/ui/ranks', f'rank_{r}.png')
    if not os.path.exists(f): fail(f'falta rank_{r}.png'); continue
    im = Image.open(f).convert('RGBA')
    if im.size != (256, 256): fail(f'rank_{r}: debe medir 256×256'); continue
    x, y = (i % rcols) * rc, (i // rcols) * rc; rs.paste(im, (x, y)); rpos[r] = [x, y]
report['ranks.webp'] = save(rs, os.path.join(ROOT, 'assets/ui/ranks/ranks.webp'), 90, alpha_quality=100)
json.dump({'cell': rc, 'w': rs.width, 'h': rs.height, 'ranks': rpos}, open(os.path.join(ROOT, 'assets/ui/ranks/ranks.json'), 'w'), indent=1)

# ---- retratos (384 → 192, opacos)
for cls in ids['classes'] + ['dummy']:
    f = glob.glob(os.path.join(SRC, f'p03*/assets/ui/portraits/portrait_{cls}.png'))
    if not f: fail(f'falta portrait_{cls}.png'); continue
    im = Image.open(f[0]).convert('RGB')
    if im.size != (384, 384): fail(f'portrait_{cls}: debe medir 384×384'); continue
    report['portrait/' + cls] = save(im.resize((192, 192), Image.LANCZOS), os.path.join(ROOT, 'assets/ui/portraits', cls + '.webp'), 88)

# ---- héroes y apariencias (768×768 con alfa, pies en y=720, centrados) → recortados al contenido
def trimmed(f, outdir, name, meta, qs=(84, 80, 76, 72), max_kb=95, anchor=True):
    im = Image.open(f).convert('RGBA'); n = name
    exp = (768, 768) if anchor else (512, 384)
    if im.size != exp: fail(f'{n}: debe medir {exp[0]}×{exp[1]} (es {im.size})'); return
    if im.getchannel('A').getextrema()[0] != 0: fail(f'{n}: debe tener alfa real (transparente en los bordes)')
    bb = bbox_alpha(im)
    if not bb: fail(f'{n}: vacío'); return
    c = im.crop(bb); out = os.path.join(outdir, n + '.webp'); size = 0
    for q in qs:
        size = save(c, out, q, alpha_quality=92)
        if size <= max_kb * 1024: break
    ent = {'w': c.width, 'h': c.height}
    if anchor: ent.update({'ax': 384 - bb[0], 'ay': 720 - bb[1]})   # pies (centro, y=720) respecto del recorte
    else: ent.update({'ox': (bb[0] + bb[2]) / 2 - 256, 'oy': (bb[1] + bb[3]) / 2 - 192})
    meta[n] = ent; report[outdir.split('assets/')[1] + '/' + n] = size
hm = {}
for f in pngs('p03*/assets/heroes/hero_*.png'): trimmed(f, os.path.join(ROOT, 'assets/heroes/art'), os.path.basename(f)[:-4], hm)
for f in pngs('p05*/assets/heroes/look_*.png'): trimmed(f, os.path.join(ROOT, 'assets/heroes/art'), os.path.basename(f)[:-4], hm)
for l in ids['looks']:
    if l not in hm: fail(f'falta {l}')
for c in ids['classes']:
    if 'hero_' + c not in hm: fail(f'falta hero_{c}')
json.dump(hm, open(os.path.join(ROOT, 'assets/heroes/art/art.json'), 'w'), indent=1)

# ---- tienda (512×384 con alfa)
sm = {}
for f in pngs('p04*/assets/shop/item_*.png'): trimmed(f, os.path.join(ROOT, 'assets/shop'), os.path.basename(f)[5:-4], sm, qs=(84, 80, 76), max_kb=60, anchor=False)
for i in ids['items']:
    if i not in sm: fail(f'falta item_{i}.png')
json.dump(sm, open(os.path.join(ROOT, 'assets/shop/shop.json'), 'w'), indent=1)

tot = sum(report.values())
json.dump({'bytes_total': tot, 'files': report}, open(os.path.join(ROOT, 'tools/assets/prepare_report.json'), 'w'), indent=1)
print(f'{len(report)} archivos, {tot/1024:.0f} KB optimizados')
if errors: print(len(errors), 'ERRORES'); sys.exit(1)
