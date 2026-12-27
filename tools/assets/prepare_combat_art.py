#!/usr/bin/env python3
"""Prepara el arte de COMBATE (v0.10, paquetes 06 «arenas» y 07 «VFX y HUD» de ChatGPT): valida medidas/alfa contra la geometría de la simulación
y escribe los WebP optimizados que viajan en el juego.

Uso:  python3 -I tools/assets/prepare_combat_art.py <carpeta que contiene p06/ y p07/ descomprimidos>
Entrada: PNG «master» (NO se versionan; el script sólo lee imágenes con Pillow, jamás ejecuta nada de los paquetes). Salida (versionada):
  assets/arenas/<arena>/base.webp          suelo+entorno opaco 1720×720 (q80)
  assets/arenas/<arena>/light.webp         pozos de luz (alfa muy bajo), recortados y a media resolución (se dibujan ×2, ADD)
  assets/arenas/<arena>/decal.webp         emblema central recortado
  assets/arenas/<arena>/<pieza>.webp       obstáculos sueltos (alfa) y piezas compartidas (antorcha, brasero, estandartes)
  assets/arenas/arenas.json                medidas, anclas y desplazamientos de cada pieza
  assets/fx/fx.webp + fx.json              atlas de los 12 efectos (proyectiles, anillos, chispas, humo, brillos)
  assets/ui/combat/*.webp                  marcos del HUD (panel 9-slice, barras, marco de habilidad)
No se usan: arena_*_front (idéntico a la base bajo y=628 y los pies nunca pasan de ahí: no hay oclusión posible), floor_*_tile (repetible, no hace falta),
deco_emblem_* (se usa el decal, nunca los dos), deco_crowd_strip (el Coliseo ya trae público en la base) y los botones de menú (el lobby aprobado se conserva)."""
import json, os, sys
from PIL import Image

SRC = sys.argv[1]
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
errors, rep = [], {}
def fail(m): errors.append(m); print('ERROR', m)
def save(im, path, q=82, lossless=False):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    im.save(path, 'WEBP', quality=q, method=6, lossless=lossless, alpha_quality=100) if not lossless else im.save(path, 'WEBP', lossless=True, method=6)
    return os.path.getsize(path)
def load(rel, size=None, mode=None):
    p = os.path.join(SRC, rel)
    if not os.path.exists(p): fail('falta ' + rel); return None
    im = Image.open(p)
    if size and im.size != size: fail(f'{rel}: se esperaba {size}, es {im.size}'); return None
    if mode and im.mode != mode: fail(f'{rel}: se esperaba {mode}, es {im.mode}'); return None
    return im.convert('RGBA') if mode != 'RGB' else im
def bbox(im, thr=6): return im.getchannel('A').point(lambda v: 255 if v > thr else 0).getbbox()

# ---------------------------------------------------------------- geometría (debe coincidir con src/sim/config.ts → ARENAS)
# En la imagen de 1720×720 el origen lógico está desplazado +220 px en x (los 1280 lógicos van centrados).
OFF = 220
FLOOR = {'coliseum': (130, 112, 1150, 628), 'ruins': (130, 112, 1150, 628), 'sanctuary': (190, 112, 1090, 628)}
# pieza → (archivo, ancla (x,y) dentro del PNG = base visual, huella Ø)  [LEEME del pack 06]
PIECES = {
  'coliseum': {'column': ('deco_coliseum_column', (70, 182), 60)},
  'ruins': {'wall_l': ('deco_ruins_wall_l', (70, 142), 68), 'wall_m': ('deco_ruins_wall_m', (55, 112), 48),
            'wall_s': ('deco_ruins_wall_s', (50, 102), 40), 'pillar': ('deco_ruins_pillar', (60, 122), 52)},
  'sanctuary': {'crystal': ('deco_sanctuary_crystal', (115, 262), 104), 'spike_a': ('deco_sanctuary_spike_a', (60, 152), 48),
                'spike_b': ('deco_sanctuary_spike_b', (60, 152), 44)},
}
SHARED = {'torch': ('deco_torch', (24, 78)), 'brazier': ('deco_brazier', (48, 92)), 'banner_red': ('deco_banner_red', (40, 142)), 'banner_blue': ('deco_banner_blue', (40, 142))}

man = {'off': OFF, 'arenas': {}, 'shared': {}}
for a, fl in FLOOR.items():
    m = man['arenas'][a] = {'floor': list(fl), 'pieces': {}}
    base = load(f'p06/assets/arenas/{a}/arena_{a}_base.png', (1720, 720), 'RGB')
    if base is not None: rep[f'{a}/base'] = save(base, os.path.join(ROOT, f'assets/arenas/{a}/base.webp'), 80)
    lt = load(f'p06/assets/arenas/{a}/arena_{a}_light.png', (1720, 720), 'RGBA')
    if lt is not None:
        bb = bbox(lt, 0)
        if not bb: fail(f'{a}: light vacío')
        else:
            c = lt.crop(bb); half = c.resize((max(1, c.width // 2), max(1, c.height // 2)), Image.LANCZOS)
            rep[f'{a}/light'] = save(half, os.path.join(ROOT, f'assets/arenas/{a}/light.webp'), 85)
            m['light'] = {'x': bb[0], 'y': bb[1], 'w': c.width, 'h': c.height, 'scale': 2, 'maxAlpha': lt.getchannel('A').getextrema()[1]}
    dc = load(f'p06/assets/arenas/{a}/floor_{a}_decal.png', (1720, 720), 'RGBA')
    if dc is not None:
        bb = bbox(dc)
        if not bb: fail(f'{a}: decal vacío')
        else:
            rep[f'{a}/decal'] = save(dc.crop(bb), os.path.join(ROOT, f'assets/arenas/{a}/decal.webp'), 88)
            m['decal'] = {'x': bb[0], 'y': bb[1], 'w': bb[2] - bb[0], 'h': bb[3] - bb[1]}
    for name, (f, anchor, foot) in PIECES[a].items():
        im = load(f'p06/assets/arenas/{a}/{f}.png', None, 'RGBA')
        if im is None: continue
        if not (0 <= anchor[0] < im.width and 0 <= anchor[1] < im.height): fail(f'{f}: ancla fuera de la imagen')
        bb = bbox(im)
        if not bb: fail(f'{f}: vacía'); continue
        c = im.crop(bb)   # se recorta al contenido; el ancla se re-expresa dentro del recorte
        rep[f'{a}/{name}'] = save(c, os.path.join(ROOT, f'assets/arenas/{a}/{name}.webp'), 92)
        m['pieces'][name] = {'w': c.width, 'h': c.height, 'ax': anchor[0] - bb[0], 'ay': anchor[1] - bb[1], 'foot': foot}
for name, (f, anchor) in SHARED.items():
    im = load(f'p06/assets/arenas/shared/{f}.png', None, 'RGBA')
    if im is None: continue
    bb = bbox(im); c = im.crop(bb)
    rep['shared/' + name] = save(c, os.path.join(ROOT, f'assets/arenas/shared/{name}.webp'), 92)
    man['shared'][name] = {'w': c.width, 'h': c.height, 'ax': anchor[0] - bb[0], 'ay': anchor[1] - bb[1]}
json.dump(man, open(os.path.join(ROOT, 'assets/arenas/arenas.json'), 'w'), indent=1)

# ---------------------------------------------------------------- VFX: un atlas (estantes, 2 px de margen)
FX = {'fx_fireball': (128, 128), 'fx_arcane_orb': (128, 128), 'fx_frost_nova': (256, 256), 'fx_ring': (256, 256), 'fx_crescent': (220, 220), 'fx_smoke': (128, 128),
      'fx_glow': (128, 128), 'fx_ember': (64, 64), 'fx_spark': (32, 32), 'fx_arrow': (46, 12), 'fx_dagger': (30, 12), 'fx_ice': (20, 34)}
ims = {}
for n, sz in FX.items():
    im = load(f'p07/assets/fx/{n}.png', sz, 'RGBA')
    if im is not None: ims[n] = im
if len(ims) == len(FX):
    order = sorted(ims, key=lambda n: -ims[n].height); AW, x, y, rowh, fr = 1024, 2, 2, 0, {}
    pos = {}
    for n in order:
        im = ims[n]
        if x + im.width + 2 > AW: x, y, rowh = 2, y + rowh + 2, 0
        pos[n] = (x, y); x += im.width + 2; rowh = max(rowh, im.height)
    AH = 1
    while AH < y + rowh + 2: AH *= 2
    atlas = Image.new('RGBA', (AW, AH), (0, 0, 0, 0))
    for n, (px, py) in pos.items(): atlas.paste(ims[n], (px, py)); fr[n[3:]] = [px, py, ims[n].width, ims[n].height]
    rep['fx/atlas'] = save(atlas, os.path.join(ROOT, 'assets/fx/fx.webp'), 90)
    json.dump({'w': AW, 'h': AH, 'frames': fr}, open(os.path.join(ROOT, 'assets/fx/fx.json'), 'w'), indent=1)

# ---------------------------------------------------------------- HUD de combate
for n, sz in {'hud_panel': (384, 384), 'hud_health_frame_gold': (320, 32), 'hud_health_frame_silver': (320, 32), 'hud_ability_frame': (88, 88)}.items():
    im = load(f'p07/assets/ui/combat/{n}.png', sz, 'RGBA')
    if im is not None: rep['ui/' + n] = save(im, os.path.join(ROOT, 'assets/ui/combat', n + '.webp'), 90)

tot = sum(rep.values())
print(f'{len(rep)} archivos, {tot/1024:.0f} KB'); [print(f'  {k:32s}{v/1024:8.1f} KB') for k, v in rep.items()]
json.dump(rep, open(os.path.join(ROOT, 'tools/assets/prepare_combat_report.json'), 'w'), indent=1)
if errors: print(len(errors), 'ERRORES'); sys.exit(1)
