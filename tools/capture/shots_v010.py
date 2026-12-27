"""Capturas reales v0.10 de las escenas (Chromium emulado, perfil aislado, sin GPU física).
Uso: python3 -I tools/capture/shots_v010.py <salida> [escena ...]   (necesita `npm run build`; usa dist/index.html con ?debug=1)
Escenas: menu characters challenges ranking shop profile settings select achievements   (arg opcional w×h: VIEW=1280x720)"""
import os, sys
from playwright.sync_api import sync_playwright
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..')
URL = "file://" + os.path.abspath(os.path.join(ROOT, 'dist', 'index.html'))
out = sys.argv[1]; scenes = sys.argv[2:] or ['menu']
vw, vh = [int(v) for v in os.environ.get('VIEW', '1280x720').split('x')]
os.makedirs(out, exist_ok=True)
ARGS = ["--use-angle=swiftshader","--enable-unsafe-swiftshader","--ignore-gpu-blocklist","--enable-webgl","--no-sandbox","--autoplay-policy=no-user-gesture-required"]
SC = "(()=>{const s=window.__game.scene.getScenes(true);return s.length?s[0].scene.key:null})()"
def until(pg, js, timeout=30000):
    w = 0
    while w < timeout:
        if pg.evaluate(js): return True
        pg.wait_for_timeout(100); w += 100
    return False
with sync_playwright() as p:
    br = p.chromium.launch(executable_path="/usr/bin/google-chrome", args=ARGS)
    ctx = br.new_context(viewport={"width": vw, "height": vh}, locale=os.environ.get('LOC', 'es-AR'), device_scale_factor=1)
    pg = ctx.new_page(); logs = []
    pg.on("pageerror", lambda e: logs.append("PAGEERROR " + str(e)))
    pg.goto(URL + "?profile=shots&debug=1")
    until(pg, SC + "==='menu'", 60000); pg.wait_for_timeout(800)
    for sc in scenes:
        data = '{}'
        if ':' in sc: sc, data = sc.split(':', 1)
        pg.evaluate("(a)=>window.__game.scene.getScenes(true).forEach(s=>s.scene.start(a[0],JSON.parse(a[1])))", [sc, data])
        until(pg, SC + "==='%s'" % sc, 20000); pg.wait_for_timeout(int(os.environ.get('WAIT', '1500')))
        pg.screenshot(path=os.path.join(out, f"{sc}{os.environ.get('SUF','')}.png"))
        print('captura', sc)
    print('errores:', logs)
    br.close()
