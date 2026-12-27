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
# AL8 opt-in: los archivos originales y las animaciones quedan intactos.
AL8 = os.environ.get('ARENA_AL8') == '1'
def asset_path(rel):
    alt = 'assets-src/kaykit-al8/' + rel
    if AL8 and rel.startswith(('characters/', 'weapons/')) and os.path.isfile(os.path.join(ROOT,alt)):
        return alt
    return KAY + rel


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

def attach_jobs(b, spec, ids=True):
    return [dict(file=b.url(asset_path(t['file'])), bone=t['bone'], tip=t.get('tip', False), rot=t.get('rot'), pos=t.get('pos'), scale=t.get('scale'), id=(t.get('id') if ids else None)) for t in spec['attach']]

def layer_job(b, spec, lid):
    """Trabajo de horneado de una capa (v0.7): sólo sus piezas/arma visibles; el cuerpo queda como oclusor de profundidad."""
    L = spec['layers'][lid]; at = []
    if L.get('attach'):
        t = L['attach']; at.append(dict(file=b.url(asset_path(t['file'])), bone=t['bone'], tip=False, rot=t.get('rot'), pos=t.get('pos'), scale=t.get('scale'), id='L'))
    return dict(mode='layer', show=['L'] + L.get('parts', []), attach=at, parts=spec.get('parts'), tintPieces=L.get('tintPieces'), extra=[dict(e, model=b.url(asset_path(e['model']))) for e in L.get('extra', [])])

def base_job(b, spec, **kw):
    R = spec['render']
    j = dict(model=b.url(asset_path(spec['model'])), attach=attach_jobs(b, spec), animFiles=[b.url(f"{KAY}animations/Rig_Medium_{n}.glb") for n in spec['animFiles']], metalness=R.get('metalness', 0.15), tint=spec.get('tint'))
    if 'layers' in spec: j['mode'] = 'body'; j['parts'] = spec.get('parts')
    j.update(kw); return j

def portrait(spec, a):
    """Busto del personaje (para el HUD y la selección): cámara más cerca, pose de reposo, mirando 3/4 hacia el frente.
    Con capas (v0.7): `portrait.webp` es el cuerpo y cada capa guarda su propio recorte `layers/<id>/portrait.webp` + `portrait` en su manifiesto."""
    P = spec['portrait']; b = Baker(); cell = P.get('cell', 192); ppu = P['pxPerUnit']
    import math
    up = P['headY'] * ppu * math.cos(math.radians(spec['render']['elevation']))
    cfg = dict(al8=AL8, cell=cell, supersample=2, elevation=spec['render']['elevation'], worldHeight=cell / ppu, anchorY=0.5 - up / cell, light=spec['render'].get('light'))
    b.call('bakeInit', cfg)
    out = os.path.join(ROOT, a.out, spec['id']); os.makedirs(out, exist_ok=True)
    def shot(job):
        b.call('bakeLoad', job)
        res = b.call('bakeAnim', dict(clip='Idle_A', t0=0.1, t1=0.2, frames=1, loop=False, dirs=8, handBone='handslot.r'))
        return Image.open(io.BytesIO(base64.b64decode(res[P.get('dir', 3)]['frames'][0]['png']))).convert('RGBA')
    im = shot(base_job(b, spec))
    im.save(os.path.join(out, 'portrait.webp'), 'WEBP', quality=90, alpha_quality=100, method=6)
    print(f"{spec['id']}: retrato {im.size} -> portrait.webp")
    for lid in spec.get('layers', {}):
        if a.layer_sel and lid not in a.layer_sel: continue
        li = shot(base_job(b, spec, **layer_job(b, spec, lid)))
        bb = li.getchannel('A').point(lambda v: 255 if v > 6 else 0).getbbox()
        d = os.path.join(out, 'layers', lid); os.makedirs(d, exist_ok=True)
        mp = os.path.join(d, 'manifest.json'); m = json.load(open(mp)) if os.path.exists(mp) else {'id': lid}
        if bb:
            li.crop(bb).save(os.path.join(d, 'portrait.webp'), 'WEBP', quality=90, alpha_quality=100, method=6); m['portrait'] = [bb[0], bb[1], bb[2] - bb[0], bb[3] - bb[1]]
        else: m['portrait'] = None
        json.dump(m, open(mp, 'w'), separators=(',', ':'))
    b.close()

def render_set(b, job, spec, only, anchor, want_tips=True):
    """Renderiza todas las animaciones de un trabajo. Devuelve (fotogramas crudos {anim/dir/i: Image}, animaciones, puntas)."""
    b.call('bakeLoad', job)
    raw = {}; anims = {}; tipsAll = {}; t0 = time.time()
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
        anims[name] = {'frames': total, 'loop': an['loop'], 'dur': round(dur, 4), 'hitFrame': hit}
        tipsAll[name] = tips
        for d in range(8):
            for i, im in enumerate(per_dir[d]): raw[f'{name}/{d}/{i}'] = im
        print(f'  {name}: {total} fotogramas x 8, impacto en {hit}  ({time.time()-t0:.0f}s)', flush=True)
    if b.errors: print('errores de consola:', [e for e in b.errors if '404' not in e][:3])
    return raw, anims, tipsAll

def write_pack(raw, man, out, scale, quality, keep_empty=True, alpha_q=100):
    """Recorta, escala y empaqueta los fotogramas en atlas WebP; completa man['frames'] / man['atlases'].
    Con keep_empty=False (capas) se omiten los fotogramas sin píxeles visibles."""
    trimmed = []; man['frames'] = {}
    for key, im in raw.items():
        if scale != 1.0: im = im.resize((max(1, round(im.width * scale)), max(1, round(im.height * scale))), Image.LANCZOS)
        bb = im.getchannel('A').point(lambda v: 255 if v > 6 else 0).getbbox()
        if bb is None:
            if not keep_empty: continue
            bb = (0, 0, 1, 1)
        tr = im.crop(bb); trimmed.append((key, tr)); man['frames'][key] = [0, 0, 0, tr.width, tr.height, bb[0], bb[1]]
    os.makedirs(out, exist_ok=True)
    for f in os.listdir(out):
        if f.startswith('atlas_'): os.remove(os.path.join(out, f))
    if not trimmed:
        man['scale'] = scale; man['atlases'] = []; return 0, 0
    atlases, pos = pack(trimmed)
    sizes = []
    for i, at in enumerate(atlases):
        used = at.getchannel('A').getbbox(); h = used[3] if used else 1
        h = min(at.height, (h + 3) // 4 * 4); at = at.crop((0, 0, at.width, h))
        path = os.path.join(out, f'atlas_{i}.webp'); at.save(path, 'WEBP', quality=quality, alpha_quality=alpha_q, method=6)
        sizes.append((at.width, at.height, os.path.getsize(path)))
    for key, (n, x, y) in pos.items(): man['frames'][key][0] = n; man['frames'][key][1] = x; man['frames'][key][2] = y
    man['scale'] = scale; man['atlases'] = [f'atlas_{i}.webp' for i in range(len(atlases))]
    return sum(z[2] for z in sizes), sum(z[0] * z[1] * 4 for z in sizes)

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('spec'); ap.add_argument('--out', default='assets/sprites'); ap.add_argument('--only', default='')
    ap.add_argument('--portrait', action='store_true', help='sólo genera el retrato (busto) del personaje y los de sus capas')
    ap.add_argument('--body', action='store_true', help='(v0.7) sólo el cuerpo')
    ap.add_argument('--layers', default='', help="(v0.7) capas a hornear separadas por coma, o 'all'")
    ap.add_argument('--quality', type=int, default=85); ap.add_argument('--layer-quality', type=int, default=68); ap.add_argument('--layer-alpha', type=int, default=80)
    ap.add_argument('--quality-dummy', type=int, default=0); ap.add_argument('--scale', type=float, default=1.0, help='escala final (0.5 = mitad de resolución)')
    a = ap.parse_args()
    spec = json.load(open(a.spec)); R = spec['render']
    only = set(filter(None, a.only.split(',')))
    a.layer_sel = set() if a.layers in ('', 'all') else set(a.layers.split(','))
    if a.portrait:
        return portrait(spec, a)
    layered = 'layers' in spec
    do_body = a.body or not (a.layers and layered) ; do_layers = layered and (a.layers != '' or not a.body)
    out = os.path.join(ROOT, a.out, spec['id'])
    cell = R['cell']; ppu = R['pxPerUnit']; anchor = (cell / 2, cell * (1 - R['anchorY']))
    cfg = dict(al8=AL8, cell=cell, supersample=R.get('supersample', 2), elevation=R['elevation'], worldHeight=cell / ppu, anchorY=R['anchorY'], light=R.get('light'))
    base = {'cell': cell, 'anchor': list(anchor), 'pxPerUnit': ppu, 'elevation': R['elevation'], 'dirs': DIRS}
    b = Baker(); b.call('bakeInit', cfg)
    if do_body:
        raw, anims, tips = render_set(b, base_job(b, spec), spec, only, anchor)
        man = dict(id=spec['id'], **base, anims=anims, tips=tips, source={'model': spec['model'], 'attach': [t['file'] for t in spec['attach']], 'animations': spec['animFiles']})
        if layered: man['layered'] = True
        disk, mem = write_pack(raw, man, out, a.scale, a.quality)
        json.dump(man, open(os.path.join(out, 'manifest.json'), 'w'), separators=(',', ':'))
        print(f"{spec['id']}{' (cuerpo)' if layered else ''}: {len(raw)} fotogramas, {len(man['atlases'])} atlas, {disk/1024:.0f} KB en disco, {mem/1048576:.1f} MB de textura en GPU")
    if do_layers:
        for lid, L in spec['layers'].items():
            if a.layer_sel and lid not in a.layer_sel: continue
            print(f'capa {lid}', flush=True)
            raw, _, _ = render_set(b, base_job(b, spec, **layer_job(b, spec, lid)), spec, only, anchor)
            d = os.path.join(out, 'layers', lid); mp = os.path.join(d, 'manifest.json')
            prev = json.load(open(mp)) if os.path.exists(mp) else {}
            man = dict(id=lid, slot=L['slot'], order=L.get('order', 50), backOrder=L.get('back', L.get('order', 50)), **base)
            if prev.get('portrait'): man['portrait'] = prev['portrait']
            disk, mem = write_pack(raw, man, d, a.scale, a.layer_quality, keep_empty=False, alpha_q=a.layer_alpha)
            json.dump(man, open(mp, 'w'), separators=(',', ':'))
            print(f"  {lid}: {len(man['frames'])} fotogramas, {disk/1024:.0f} KB, {mem/1048576:.1f} MB GPU")
    b.close()

if __name__ == '__main__': main()
