"""Prueba de navegador: diferenciación jugador (azul) / rival (rojo) en los 6 espejos y en 6 cruces.
Uso: python3 -I tests/browser/teams.py [ruta/index.html]   (sobre dist/ de producción)
Mide píxeles reales: el anillo del suelo de cada luchador, el cuerpo (recoloración selectiva) y las marcas."""
import os, sys, io
from playwright.sync_api import sync_playwright
from PIL import Image

PATH = sys.argv[1] if len(sys.argv) > 1 else os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'dist', 'index.html')
URL = "file://" + PATH
res = []
def check(name, ok, info=''):
    res.append((name, bool(ok), info)); print(('OK   ' if ok else 'FALLA'), name, info)
def until(pg, js, timeout=30000, step=100):
    w = 0
    while w < timeout:
        if pg.evaluate(js): return True
        pg.wait_for_timeout(step); w += step
    return False
FIGHT = "window.__game.scene.getScene('fight')"
CLASSES = ['warrior', 'mage', 'assassin', 'archer', 'barbarian', 'rogue']
ARGS = ["--use-angle=swiftshader","--enable-unsafe-swiftshader","--ignore-gpu-blocklist","--enable-webgl","--no-sandbox","--autoplay-policy=no-user-gesture-required"]

def ring_score(im, cx, cy):
    """(píxeles azulados, píxeles rojizos) en el anillo del suelo alrededor de (cx, cy)."""
    import math
    blue = red = 0
    px = im.load()
    for a in range(0, 360, 3):
        for rad in (44, 46, 48):
            x = int(cx + math.cos(math.radians(a)) * rad); y = int(cy + 4 + math.sin(math.radians(a)) * rad * 0.45)
            if 0 <= x < im.width and 0 <= y < im.height:
                r, g, b = px[x, y][:3]
                if b > r + 45 and b > 120: blue += 1
                if r > b + 60 and r > 150: red += 1
    return blue, red

def body_tint(im, cx, cy):
    """Diferencia R-B media sobre los píxeles saturados del cuerpo (zona sobre los pies)."""
    px = im.load(); tot = n = 0
    for y in range(int(cy - 95), int(cy - 10)):
        for x in range(int(cx - 38), int(cx + 38)):
            if 0 <= x < im.width and 0 <= y < im.height:
                r, g, b = px[x, y][:3]
                mx, mn = max(r, g, b), min(r, g, b)
                if mx > 60 and (mx - mn) > 50: tot += (r - b); n += 1
    return (tot / n if n else 0), n

with sync_playwright() as p:
    br = p.chromium.launch(executable_path="/usr/bin/google-chrome", args=ARGS)
    ctx = br.new_context(viewport={"width": 1280, "height": 720}, locale="es-AR")
    pg = ctx.new_page(); logs = []
    pg.on("pageerror", lambda e: logs.append(str(e)))
    pg.on("console", lambda m: logs.append(m.text) if m.type == "error" and "GPU stall" not in m.text else None)
    pairs = [(c, c) for c in CLASSES] + [('warrior', 'mage'), ('archer', 'rogue'), ('barbarian', 'assassin'), ('mage', 'mage')]
    for (a, b) in pairs:
        mirror = a == b
        tag = f"{a} vs {b}" + (" (espejo)" if mirror else "")
        pg.goto(URL + f"?profile=t&scene=fight&p={a}&r={b}&d=easy&arena=ruins&debug=1")
        ok = until(pg, FIGHT + ".match && " + FIGHT + ".match.state==='fighting'", 40000)
        if not ok: check(f"{tag}: la partida empieza", False); continue
        pg.evaluate("(()=>{const f=" + FIGHT + ";f.runner.ais[1]=null;const m=f.match.fighters;m[0].x=m[0].px=420;m[0].y=m[0].py=420;m[1].x=m[1].px=860;m[1].y=m[1].py=420;m[0].locked=true;m[1].locked=true;})()")
        pg.wait_for_timeout(700)
        im = Image.open(io.BytesIO(pg.screenshot())).convert('RGB')
        b0, r0 = ring_score(im, 420, 420); b1, r1 = ring_score(im, 860, 420)
        check(f"{tag}: anillo del jugador azul y NO rojo", b0 >= 12 and b0 > r0 * 3, f"azul={b0} rojo={r0}")
        check(f"{tag}: anillo del rival rojo y NO azul", r1 >= 12 and r1 > b1 * 3, f"azul={b1} rojo={r1}")
        t0, n0 = body_tint(im, 420, 420); t1, n1 = body_tint(im, 860, 420)
        if mirror:
            check(f"{tag}: el cuerpo del rival es más rojizo que el del jugador (recoloración selectiva)", t1 - t0 > 8, f"R-B jugador={t0:.1f} rival={t1:.1f}")
            check(f"{tag}: el sprite NO se tiñe entero (sigue habiendo color propio)", n0 > 300 and n1 > 300, f"px={n0},{n1}")
        pl = pg.evaluate("(()=>{const f=" + FIGHT + ";return f.marks.map(m=>m.o.team.id+':'+m.o.team.key+':'+m.o.team.ring)})()")
        check(f"{tag}: marcas de equipo distintas (azul sólido / rojo discontinuo, ids de equipo)", pl[0] != pl[1] and 'blue:solid' in pl[0] and 'red:dashed' in pl[1], str(pl))
    # etiquetas no basadas en color
    lab = pg.evaluate("(()=>{const f=" + FIGHT + ";return f.marks.map(m=>m.lab.text)})()")
    check("etiquetas de texto TÚ / IA (indicador sin depender del color)", lab[0] != lab[1] and lab[0] != '' and lab[1] != '', str(lab))
    errs = [l for l in logs if 'accounts.google' not in l]
    check("sin errores de consola", not errs, '; '.join(errs[:3]))
    br.close()
bad = [r for r in res if not r[1]]
print(f"\n{len(res)-len(bad)}/{len(res)} comprobaciones correctas")
sys.exit(1 if bad else 0)
