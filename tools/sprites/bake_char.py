#!/usr/bin/env python3
"""
Genera los sprites de un personaje a partir de un modelo GLB (KayKit) y una especificación JSON.

  python3 -I tools/sprites/bake_char.py tools/sprites/specs/warrior.json [--out assets/sprites] [--only idle,run] [--quality 85]

Para cada animación y cada una de las 8 direcciones (N, NE, E, SE, S, SO, O, NO) renderiza fotogramas con cámara ortográfica
inclinada y fondo transparente (three.js dentro de Chrome sin cabeza), recorta cada fotograma a su contenido, los empaqueta en
atlas WebP y escribe `manifest.json` con: tamaño de celda, punto de anclaje (pies), duración, fotograma de impacto de cada
animación y la posición de la mano y de la punta del arma en cada fotograma.
Requiere: Python 3 + Pillow + Playwright, Google Chrome y `npm install` (three.js, sólo como herramienta de generación).
"""
import argparse, base64, io, json, os, sys, time
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from bakelib import Baker, ROOT
from PIL import Image

DIRS = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW']
KAY = 'assets-src/kaykit/'

def pack(frames, size=2048, pad=1):
    """Empaquetado por estantes. frames: lista de (key, Image). Devuelve (atlas Images, posiciones {key:(atlas,x,y)})."""
    items = sorted(frames, key=lambda kv: -kv[1].height)
    atlases, pos = [], {}
    cur = Image.new('RGBA', (size, size), (0, 0, 0, 0)); x = y = shelf = 0; n = 0
    for key, im in items:
        w, h = im.size
        if x + w + pad > size: x = 0; y += shelf + pad; shelf = 0
        if y + h + pad > size:
            atlases.append(cur); cur = Image.new('RGBA', (size, size), (0, 0, 0, 0)); x = y = shelf = 0; n += 1
        cur.alpha_composite(im, (x, y)); pos[key] = (n, x, y); x += w + pad; shelf = max(shelf, h)
    # recorta el último atlas a la altura usada (potencia de 2 no es necesaria en WebGL2/WebGL1 sin mipmaps)
    atlases.append(cur)
    return atlases, pos

def portrait(spec, a):
    """Busto del personaje (para el HUD y la selección): cámara más cerca, pose de reposo, mirando 3/4 hacia el frente."""
    P = spec['portrait']; b = Baker(); cell = P.get('cell', 192); ppu = P['pxPerUnit']
    import math
    up = P['headY'] * ppu * math.cos(math.radians(spec['render']['elevation']))
    cfg = dict(cell=cell, supersample=2, elevation=spec['render']['elevation'], worldHeight=cell / ppu, anchorY=0.5 - up / cell, light=spec['render'].get('light'))
    b.call('bakeInit', cfg)
    job = dict(model=b.url(KAY + spec['model']), attach=[dict(file=b.url(KAY + t['file']), bone=t['bone'], tip=False) for t in spec['attach']], animFiles=[b.url(f"{KAY}animations/Rig_Medium_{n}.glb") for n in spec['animFiles']], metalness=spec['render'].get('metalness', 0.15), tint=spec.get('tint'))
    b.call('bakeLoad', job)
    res = b.call('bakeAnim', dict(clip='Idle_A', t0=0.1, t1=0.2, frames=1, loop=False, dirs=8, handBone='handslot.r'))
    im = Image.open(io.BytesIO(base64.b64decode(res[P.get('dir', 3)]['frames'][0]['png']))).convert('RGBA')
    out = os.path.join(ROOT, a.out, spec['id']); os.makedirs(out, exist_ok=True)
    im.save(os.path.join(out, 'portrait.webp'), 'WEBP', quality=90, alpha_quality=100, method=6)
    b.close(); print(f"{spec['id']}: retrato {im.size} -> portrait.webp")

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('spec'); ap.add_argument('--out', default='assets/sprites'); ap.add_argument('--only', default='')
    ap.add_argument('--portrait', action='store_true', help='sólo genera el retrato (busto) del personaje')
    ap.add_argument('--quality', type=int, default=85); ap.add_argument('--scale', type=float, default=1.0, help='escala final (0.5 = mitad de resolución)')
    a = ap.parse_args()
    spec = json.load(open(a.spec)); R = spec['render']
    only = set(filter(None, a.only.split(',')))
    if a.portrait:
        return portrait(spec, a)
    b = Baker()
    cell = R['cell']; ppu = R['pxPerUnit']
    cfg = dict(cell=cell, supersample=R.get('supersample', 2), elevation=R['elevation'], worldHeight=cell / ppu, anchorY=R['anchorY'], light=R.get('light'))
    b.call('bakeInit', cfg)
    job = dict(model=b.url(KAY + spec['model']), attach=[dict(file=b.url(KAY + t['file']), bone=t['bone'], tip=t.get('tip', False), rot=t.get('rot'), pos=t.get('pos'), scale=t.get('scale')) for t in spec['attach']],
               animFiles=[b.url(f"{KAY}animations/Rig_Medium_{n}.glb") for n in spec['animFiles']], metalness=R.get('metalness', 0.15), tint=spec.get('tint'))
    b.call('bakeLoad', job)
    anchor = (cell / 2, cell * (1 - R['anchorY']))
    raw = {}; man = {'id': spec['id'], 'cell': cell, 'anchor': list(anchor), 'pxPerUnit': ppu, 'elevation': R['elevation'], 'dirs': DIRS, 'anims': {}, 'frames': {}, 'tips': {}, 'source': {'model': spec['model'], 'attach': [t['file'] for t in spec['attach']], 'animations': spec['animFiles']}}
    t0 = time.time()
    for name, an in spec['anims'].items():
        if only and name not in only: continue
        segs = an['segments']; total = sum(s['frames'] for s in segs); dur = sum(s['t1'] - s['t0'] for s in segs)
        per_dir = [[] for _ in DIRS]; tips = [[] for _ in DIRS]
        for s in segs:
            res = b.call('bakeAnim', dict(clip=s['clip'], t0=s['t0'], t1=s['t1'], frames=s['frames'], loop=an['loop'] and len(segs) == 1, dirs=8, handBone='handslot.r'))
            for d, r in enumerate(res):
                for fr in r['frames']:
                    per_dir[d].append(Image.open(io.BytesIO(base64.b64decode(fr['png']))).convert('RGBA'))
                    tips[d].append([round(fr['tip'][0] - anchor[0], 1), round(fr['tip'][1] - anchor[1], 1), round(fr['hand'][0] - anchor[0], 1), round(fr['hand'][1] - anchor[1], 1)])
        hit = None
        if 'hitT' in an:
            rem = an['hitT']; off = 0
            for s in segs:
                sd = s['t1'] - s['t0']
                if rem <= sd + 1e-6: hit = off + int(round(rem / sd * (s['frames'] - 1))); break
                rem -= sd; off += s['frames']
            if hit is None: hit = total - 1
        man['anims'][name] = {'frames': total, 'loop': an['loop'], 'dur': round(dur, 4), 'hitFrame': hit}
        man['tips'][name] = tips
        for d in range(8):
            for i, im in enumerate(per_dir[d]): raw[f'{name}/{d}/{i}'] = im
        print(f'  {name}: {total} fotogramas x 8, impacto en {hit}  ({time.time()-t0:.0f}s)', flush=True)
    if b.errors: print('errores de consola:', [e for e in b.errors if '404' not in e][:3])
    b.close()
    # recorte, escala opcional, empaquetado
    S = a.scale; trimmed = []
    for key, im in raw.items():
        if S != 1.0: im = im.resize((max(1, round(im.width * S)), max(1, round(im.height * S))), Image.LANCZOS)
        bb = im.getchannel('A').point(lambda v: 255 if v > 6 else 0).getbbox()
        if bb is None: bb = (0, 0, 1, 1)
        tr = im.crop(bb); trimmed.append((key, tr)); man['frames'][key] = [0, 0, 0, tr.width, tr.height, bb[0], bb[1]]
    atlases, pos = pack(trimmed)
    out = os.path.join(ROOT, a.out, spec['id']); os.makedirs(out, exist_ok=True)
    for f in os.listdir(out):
        if f.startswith('atlas_'): os.remove(os.path.join(out, f))
    sizes = []
    for i, at in enumerate(atlases):
        used = at.getchannel('A').getbbox(); h = used[3] if used else 1
        h = min(at.height, 1 << max(1, (h - 1).bit_length())); at = at.crop((0, 0, at.width, h))
        path = os.path.join(out, f'atlas_{i}.webp'); at.save(path, 'WEBP', quality=a.quality, alpha_quality=100, method=6)
        sizes.append((at.width, at.height, os.path.getsize(path)))
    for key, (n, x, y) in pos.items(): man['frames'][key][0] = n; man['frames'][key][1] = x; man['frames'][key][2] = y
    man['scale'] = S; man['atlases'] = [f'atlas_{i}.webp' for i in range(len(atlases))]
    json.dump(man, open(os.path.join(out, 'manifest.json'), 'w'), separators=(',', ':'))
    tot = sum(s[2] for s in sizes); mem = sum(s[0] * s[1] * 4 for s in sizes)
    print(f"{spec['id']}: {len(raw)} fotogramas, {len(atlases)} atlas {[(w,h) for w,h,_ in sizes]}, {tot/1024:.0f} KB en disco, {mem/1048576:.1f} MB de textura en GPU")

if __name__ == '__main__': main()
