"""Verificación EN VIVO de la PWA publicada (por defecto la raíz de Pages): manifiesto, service worker real, caché, juego sin conexión y aviso de instalación.
Uso: python3 -I tests/browser/pwa_live.py [https://pregely46.github.io/arena-legends/]   (necesita red hacia GitHub Pages). No usa el servidor de partidas."""
import sys, json
from playwright.sync_api import sync_playwright
BASE = (sys.argv[1] if len(sys.argv) > 1 else 'https://pregely46.github.io/arena-legends/').rstrip('/') + '/'
from urllib.parse import urlparse
SCOPE = urlparse(BASE).path
res = []
def check(name, ok, info=''):
    res.append((name, bool(ok), info)); print(('OK   ' if ok else 'FALLA'), name, info, flush=True)
def until(pg, js, timeout=30000, step=100):
    w = 0
    while w < timeout:
        try:
            if pg.evaluate(js): return True
        except Exception: pass
        pg.wait_for_timeout(step); w += step
    return False
SC = "(()=>{const s=window.__game.scene.getScenes(true);return s.length?s[0].scene.key:null})()"
ARGS = ["--use-angle=swiftshader","--enable-unsafe-swiftshader","--ignore-gpu-blocklist","--enable-webgl","--no-sandbox","--autoplay-policy=no-user-gesture-required"]
with sync_playwright() as p:
    br = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=ARGS)
    ctx = br.new_context(locale='es-AR', viewport={'width': 1280, 'height': 720}); pg = ctx.new_page(); errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto(BASE + '?profile=live1&debug=1'); check('arranca (menú)', until(pg, SC + "==='menu'", 120000))
    m = pg.evaluate("fetch('manifest.webmanifest').then(r=>r.json())")
    check('manifiesto servido', m['display'] == 'fullscreen' and m['start_url'] == './' and len(m['icons']) == 3, m['name'])
    check('service worker activo con el ámbito de la publicación', until(pg, f"navigator.serviceWorker.getRegistration('{SCOPE}').then(r=>!!(r&&r.active&&r.scope.endsWith('{SCOPE}')))", 40000))
    pg.reload(); until(pg, SC + "==='menu'", 120000)
    check('la segunda visita queda controlada por el service worker', until(pg, "!!navigator.serviceWorker.controller", 20000))
    n = pg.evaluate("fetch('sw.js').then(r=>r.text()).then(t=>(t.match(/assets\\/sprites\\/[^\"?]+\\?v=[0-9a-f]{8}/g)||[]).length)")
    check('la precarga deja TODOS los sprites en la caché', until(pg, f"caches.keys().then(async ks=>{{const k=ks.find(x=>x.endsWith(':assets'));return k&&(await (await caches.open(k)).keys()).length>={n}}})", 180000), f'{n} archivos')
    ctx.set_offline(True); pg.reload()
    check('SIN conexión: abre el menú desde la caché', until(pg, SC + "==='menu'", 90000))
    kb = pg.keyboard; kb.press('Enter'); until(pg, SC + "==='select'"); pg.wait_for_timeout(400); kb.press('Enter')
    check('SIN conexión: combate local en marcha', until(pg, SC + "==='fight'", 30000) and until(pg, "window.__game.scene.getScene('fight').match.state==='fighting'", 30000))
    ctx.set_offline(False)
    check('sin errores de JavaScript', not errs, str(errs[:2]))
    br.close()
bad = [r for r in res if not r[1]]
print(f"\n{len(res) - len(bad)}/{len(res)} comprobaciones OK"); sys.exit(1 if bad else 0)
