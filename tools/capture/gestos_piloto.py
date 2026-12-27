"""Hoja de gestos del piloto: las tres variantes (A/B/C) del ataque básico de Guerrero y Arquero, cuadro a cuadro (60 Hz, avance manual del juego).
Cada fila = una variante; columnas = un cuadro cada 2 ticks. Sirve para comparar los tres gestos SIN sonido.
Uso: python3 -I tools/capture/gestos_piloto.py <guerrero|arquero> <salida.png> [ruta/index.html]"""
import os, sys
from playwright.sync_api import sync_playwright
from PIL import Image, ImageDraw
who = 0 if sys.argv[1] == 'guerrero' else 1; out = sys.argv[2]
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..')
PATH = sys.argv[3] if len(sys.argv) > 3 else os.path.join(ROOT, 'dist-piloto', 'index.html')
ARGS = ["--use-angle=swiftshader","--enable-unsafe-swiftshader","--ignore-gpu-blocklist","--enable-webgl","--no-sandbox"]
STEP = "(()=>{const a=window.__arena; a.__t+=1000/60; window.__game.step(a.__t,1000/60);})()"
tmp = out + '.tmp.png'
with sync_playwright() as p:
    b = p.chromium.launch(executable_path="/usr/bin/google-chrome", args=ARGS)
    pg = b.new_context(viewport={"width": 1280, "height": 720}, locale="es-AR").new_page()
    pg.goto("file://" + os.path.abspath(PATH) + "?debug=1&profile=gest&scene=fight&p=warrior&r=archer&d=easy&arena=coliseum&pilot=piloto&pseed=7")
    for _ in range(300):
        pg.wait_for_timeout(300)
        if pg.evaluate("window.__arena&&window.__arena.match&&window.__arena.match.state==='fighting'"): break
    pg.evaluate("window.__game.loop.sleep(); window.__arena.__t=20000; window.__arena.runner.ais[1]=null")   # sin IA: sólo se ve el gesto pedido
    rows = []
    for v, r in enumerate((0.1, 0.5, 0.9)):
        pg.evaluate("""([who,r])=>{const a=window.__arena; for(const f of a.match.fighters) f.cd.basic=0; a.pilotFx.last=[-1,-1]; a.pilotFx.pend=[-1,-1]; a.pilotFx.rnd=()=>r; a.runner.press(who,'basic');}""", [who, r])
        fr = []
        for k in range(28):
            pg.evaluate(STEP)
            x, y = pg.evaluate("(()=>{const f=window.__arena.match.fighters[%d];return [f.x,f.y]})()" % who)
            pg.screenshot(path=tmp, clip={"x": max(0, x - 110), "y": max(0, y - 150), "width": 220, "height": 200}); fr.append(Image.open(tmp).copy())
        rows.append(fr)
        for _ in range(60): pg.evaluate(STEP)
    b.close()
sel = list(range(0, 28, 2)); W, H = 220, 200
sheet = Image.new('RGB', (W * len(sel), H * 3 + 0)); d = ImageDraw.Draw(sheet)
for v, fr in enumerate(rows):
    for j, k in enumerate(sel): sheet.paste(fr[k], (j * W, v * H))
    d.rectangle((0, v * H, 40, v * H + 26), fill=(0, 0, 0)); d.text((12, v * H + 7), 'ABC'[v], fill=(255, 220, 120))
sheet.save(out); os.remove(tmp); print('ok', out, sheet.size)
