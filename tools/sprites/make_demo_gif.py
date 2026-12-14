"""GIFs de demostración a partir de los atlas ya generados (no renderiza nada nuevo).
python3 -I tools/sprites/make_demo_gif.py <carpeta de salida>"""
import json, os, sys
from PIL import Image, ImageDraw
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..')); out = sys.argv[1]; os.makedirs(out, exist_ok=True)
def load(cls):
    d = f"{ROOT}/assets/sprites/{cls}"; m = json.load(open(d + '/manifest.json'))
    return m, [Image.open(f"{d}/{a}").convert('RGBA') for a in m['atlases']]
def frame(m, ims, anim, dr, i, cell):
    f = m['frames'][f"{anim}/{dr}/{i}"]; c = Image.new('RGBA', (cell, cell), (0, 0, 0, 0))
    c.alpha_composite(ims[f[0]].crop((f[1], f[2], f[1] + f[3], f[2] + f[4])), (f[5], f[6])); return c
def bg(w, h):
    im = Image.new('RGBA', (w, h), (196, 168, 118, 255)); d = ImageDraw.Draw(im)
    for y in range(h): d.line([(0, y), (w, y)], fill=(196 - y // 12, 168 - y // 12, 118 - y // 14, 255))
    return im
DIRS = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW']
def sheet_gif(path, anim, cls_list, fps, ticks):
    ms = [load(c) for c in cls_list]; cell = int(ms[0][0]['cell'] * ms[0][0]['scale']); Z = 1
    W, H = cell * 8, cell * len(cls_list); frames = []
    for t in range(ticks):
        im = bg(W, H)
        for r, (m, ims) in enumerate(ms):
            n = m['anims'][anim]['frames']
            for d in range(8):
                f = frame(m, ims, anim, d, t % n, cell); im.alpha_composite(f, (d * cell, r * cell))
        d = ImageDraw.Draw(im)
        for k, nme in enumerate(DIRS): d.text((k * cell + 6, 4), nme, fill=(40, 24, 10, 255))
        frames.append(im.convert('P', palette=Image.ADAPTIVE, colors=128))
    frames[0].save(path, save_all=True, append_images=frames[1:], duration=int(1000 / fps), loop=0, disposal=2)
sheet_gif(f"{out}/8-direcciones-carrera.gif", 'run', ['warrior', 'mage'], 15, 24)
sheet_gif(f"{out}/8-direcciones-reposo.gif", 'idle', ['warrior', 'mage'], 6, 12)
# ataques: cada animación, orientada al este y al sur-este
def attacks(path, cls, anims, fps):
    m, ims = load(cls); cell = int(m['cell'] * m['scale']); n = max(m['anims'][a]['frames'] for a in anims)
    W, H = cell * len(anims), cell * 2; frames = []
    for t in range(n + 3):
        im = bg(W, H); d = ImageDraw.Draw(im)
        for c, a in enumerate(anims):
            k = m['anims'][a]['frames']; i = min(t, k - 1)
            for r, dr in enumerate((2, 3)): im.alpha_composite(frame(m, ims, a, dr, i, cell), (c * cell, r * cell))
            d.text((c * cell + 6, 4), a + (' ◀impacto' if m['anims'][a]['hitFrame'] == i else ''), fill=(40, 24, 10, 255))
        frames.append(im.convert('P', palette=Image.ADAPTIVE, colors=128))
    frames[0].save(path, save_all=True, append_images=frames[1:], duration=int(1000 / fps), loop=0, disposal=2)
attacks(f"{out}/guerrero-ataques.gif", 'warrior', ['basic', 'heavy', 'charge', 'bash', 'fury', 'dodge'], 10)
attacks(f"{out}/mago-hechizos.gif", 'mage', ['basic', 'fireball', 'blink', 'nova', 'barrier', 'storm'], 10)
print(os.listdir(out))
