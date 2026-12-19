"""Prueba de la publicación en GitHub Pages (v0.9.0): réplica local del sitio con la PWA estable en /arena-legends/, la de prueba en /arena-legends/beta/
y el respaldo de la v0.7 en /arena-legends/v0.7/ (los tres en el MISMO origen, como en pregely46.github.io).
Uso: npm run build:pwa && node scripts/build.cjs --pwa --channel=beta --out=dist-pwa-beta/index.html && python3 -I tests/browser/pwa_pages.py
  (la v0.7 se toma de la rama de Pages: git show origin/claude/arena-legends-pages:v0.7/index.html, o del index.html de la raíz si todavía no hay respaldo)
Comprueba: ámbitos y cachés separados raíz/beta, actualizar una no toca la otra, el respaldo v0.7 sigue funcionando sin ser interceptado,
y que el PROGRESO de la v0.7 (perfil, progreso, tienda, ajustes) se conserva al abrir la v0.9.0 en la raíz y tras actualizarla."""
import os, sys, json, shutil, tempfile, threading, functools, subprocess, re
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from playwright.sync_api import sync_playwright

ROOT = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..'))
for d in ('dist-pwa', 'dist-pwa-beta'):
    if not os.path.exists(os.path.join(ROOT, d, 'sw.js')): sys.exit(f'falta {d}/ (ver «Uso» en la cabecera)')
def v07():
    for ref in ('origin/claude/arena-legends-pages:v0.7/index.html', 'origin/claude/arena-legends-pages:index.html'):
        r = subprocess.run(['git', 'show', ref], cwd=ROOT, capture_output=True)
        if r.returncode == 0 and b'__game' in r.stdout and b'arena-build' not in r.stdout: return r.stdout
    sys.exit('no se encontró la v0.7 en la rama de Pages')
TMP = tempfile.mkdtemp(prefix='arena-pages-'); SITE = os.path.join(TMP, 'arena-legends')
shutil.copytree(os.path.join(ROOT, 'dist-pwa'), SITE); shutil.copytree(os.path.join(ROOT, 'dist-pwa-beta'), os.path.join(SITE, 'beta'))
os.makedirs(os.path.join(SITE, 'v0.7')); open(os.path.join(SITE, 'v0.7', 'index.html'), 'wb').write(v07())
PORT = 8796; BASE = f'http://127.0.0.1:{PORT}/arena-legends/'
class H(SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
    def end_headers(self):
        if not self.path.split('?')[0].endswith('sw.js'): self.send_header('Cache-Control', 'max-age=600')
        super().end_headers()
srv = ThreadingHTTPServer(('127.0.0.1', PORT), functools.partial(H, directory=TMP)); threading.Thread(target=srv.serve_forever, daemon=True).start()
res = []
def check(name, ok, info=''):
    res.append((name, bool(ok), info)); print(('OK   ' if ok else 'FALLA'), name, info)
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
CACHES = "(async()=>{const o={};for(const k of await caches.keys()){o[k]=(await (await caches.open(k)).keys()).length}return o})()"
SNAP = """()=>({p:window.__META.profile, g:window.__META.progress, s:window.__META.settings, shop:window.__META.shop})"""
J = lambda o: json.dumps(o, sort_keys=True)

with sync_playwright() as p:
    br = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=ARGS)
    ctx = br.new_context(locale='es-AR', viewport={'width': 1280, 'height': 720})   # UN solo contexto = un solo origen, como en Pages
    pg = ctx.new_page(); errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)))

    # --- 1. progreso creado con la v0.7 publicada (respaldo)
    pg.goto(BASE + 'v0.7/index.html?profile=mig&debug=1')
    check('el respaldo v0.7 arranca (menú) desde /v0.7/', until(pg, SC + "==='menu'", 90000))
    check('la v0.7 NO tiene service worker ni manifiesto', pg.evaluate("!document.querySelector('link[rel=manifest]')"))
    pg.evaluate("""()=>{window.__META.recordMatch({id:'seed1',mode:'casual',ranked:false,player:'warrior',rival:'mage',diff:'easy',arena:'coliseum',winner:0,time:60,dealt:900,taken:100,interrupts:0,ultInterrupts:0,dodges:0,bigDodges:0,projFired:0,projHit:0,meleeThrown:0,meleeHit:0,hpFrac:0.9});
      window.__META.progress.name='Probadora'; window.__META.settings.music=0.37; window.__META.saveSettings(); window.__META.saveProgressNow()}""")
    pg.wait_for_timeout(400)
    old = pg.evaluate("(" + SNAP + ")()"); keys07 = pg.evaluate("Object.keys(localStorage).filter(k=>k.includes('.mig.')).sort()")
    check('v0.7: progreso sembrado (1 partida, XP>0, música 0,37)', old['p']['played'] == 1 and old['g']['xp'] > 0 and abs(old['s']['music'] - 0.37) < 1e-6, f"played={old['p']['played']} xp={old['g']['xp']}")

    # --- 2. la v0.9.0 en la RAÍZ, mismo origen: el progreso sigue ahí
    pg.goto(BASE + '?profile=mig&debug=1')
    check('v0.9.0 en la raíz arranca (menú)', until(pg, SC + "==='menu'", 90000))
    now = pg.evaluate("(" + SNAP + ")()")
    check('el PROGRESO de la v0.7 se conserva (perfil, progreso, ajustes, tienda)', J(now['p']) == J(old['p']) and J(now['g']) == J(old['g']) and abs(now['s']['music'] - 0.37) < 1e-6 and J(now['shop']) == J(old['shop']),
          '' if J(now['p']) == J(old['p']) else f"perfil distinto: {J(now['p'])[:120]}")
    check('el nombre del jugador y la partida registrada siguen', now['p']['played'] == 1 and now['g']['name'] == 'Probadora', str(now['g']['name']))
    check('las claves de almacenamiento no cambiaron de nombre', all(pg.evaluate(f"localStorage.getItem('{k}')!==null") for k in keys07))

    # --- 3. service workers: ámbitos y cachés separados raíz / beta
    check('raíz: service worker con ámbito /arena-legends/', until(pg, "navigator.serviceWorker.getRegistration('/arena-legends/').then(r=>!!(r&&r.active&&r.scope.endsWith('/arena-legends/')))", 30000))
    pg.reload(); until(pg, SC + "==='menu'", 90000)
    check('raíz: la página queda controlada por /arena-legends/sw.js', until(pg, "!!navigator.serviceWorker.controller && navigator.serviceWorker.controller.scriptURL.endsWith('/arena-legends/sw.js')", 20000))
    mroot = pg.evaluate("fetch('manifest.webmanifest').then(r=>r.json())"); check('manifiesto de la raíz: «ARENA LEGENDS», inicio ./ (= /arena-legends/)', mroot['name'] == 'ARENA LEGENDS' and mroot['start_url'] == './' and mroot['scope'] == './')
    sw_src = open(os.path.join(SITE, 'sw.js'), encoding='utf8').read()
    n_all = len(re.findall(r'assets/sprites/[^"?]+\?v=[0-9a-f]{8}', sw_src))
    until(pg, f"(async()=>(await (await caches.open('arena:/arena-legends/:assets')).keys()).length)().then(n=>n>={n_all})", 120000)
    pg.goto(BASE + 'beta/?profile=mig&debug=1'); until(pg, SC + "==='menu'", 90000)
    until(pg, "navigator.serviceWorker.getRegistration('/arena-legends/beta/').then(r=>!!(r&&r.active))", 30000)
    pg.reload(); until(pg, SC + "==='menu'", 90000)
    check('beta: su propio service worker (ámbito /arena-legends/beta/) la controla', until(pg, "!!navigator.serviceWorker.controller && navigator.serviceWorker.controller.scriptURL.endsWith('/arena-legends/beta/sw.js')", 20000))
    mbeta = pg.evaluate("fetch('manifest.webmanifest').then(r=>r.json())"); check('manifiesto de beta con otro nombre («β (prueba)») para distinguirla al instalar', 'β' in mbeta['name'] and mbeta['name'] != mroot['name'], mbeta['name'])
    until(pg, f"(async()=>(await (await caches.open('arena:/arena-legends/beta/:assets')).keys()).length)().then(n=>n>={n_all})", 120000)
    c = pg.evaluate(CACHES)
    check('cachés separadas por ámbito (app y sprites de raíz y de beta)', all(any(k.startswith(f'arena:{s}:app:') for k in c) and c.get(f'arena:{s}:assets', 0) >= n_all for s in ('/arena-legends/', '/arena-legends/beta/')), json.dumps(c))
    check('las dos instancias comparten el progreso (mismo origen) sin interferir', J(pg.evaluate("(" + SNAP + ")()")['p']) == J(old['p']))

    # --- 4. actualizar la RAÍZ no toca la caché de beta (y viceversa), y el progreso sobrevive
    pg.goto(BASE + '?profile=mig&debug=1'); until(pg, SC + "==='menu'", 90000)
    before = pg.evaluate(CACHES); build0 = pg.evaluate("document.querySelector('meta[name=arena-build]').content"); new_build = build0 + '-pruebaRaiz'
    for f in ('sw.js', 'index.html'):
        fp = os.path.join(SITE, f); s = open(fp, encoding='utf8').read().replace(build0, new_build); open(fp, 'w', encoding='utf8').write(s)
    pg.evaluate("navigator.serviceWorker.getRegistration('/arena-legends/').then(r=>r.update())")
    check('raíz: versión nueva detectada y aviso mostrado', until(pg, "window.__pwa.state().updateReady && window.__pwa.state().banner==='update'", 30000))
    with pg.expect_navigation(timeout=60000): pg.click('#pwa-update')
    until(pg, SC + "==='menu'", 90000)
    after = pg.evaluate(CACHES)
    check('raíz: actualizada a la versión nueva', pg.evaluate("document.querySelector('meta[name=arena-build]').content") == new_build)
    check('raíz: caché vieja borrada y nueva creada', f'arena:/arena-legends/:app:{build0}' not in after and f'arena:/arena-legends/:app:{new_build}' in after, json.dumps(after))
    check('actualizar la raíz NO tocó las cachés de beta', {k: v for k, v in after.items() if '/beta/' in k} == {k: v for k, v in before.items() if '/beta/' in k} and any('/beta/' in k for k in after))
    check('tras actualizar, el progreso sigue intacto', J(pg.evaluate("(" + SNAP + ")()")['p']) == J(old['p']))

    # --- 5. sin conexión desde la raíz instalada; el respaldo v0.7 no es interceptado por el SW de la raíz
    ctx.set_offline(True); pg.reload()
    check('SIN conexión: la raíz abre desde la caché con el progreso', until(pg, SC + "==='menu'", 90000) and pg.evaluate("window.__META.profile.played") == 1)
    ctx.set_offline(False)
    pg.goto(BASE + 'v0.7/index.html?profile=mig&debug=1')
    check('con el SW de la raíz activo, /v0.7/ sigue sirviendo la v0.7 (no la v0.9)', until(pg, SC + "==='menu'", 90000) and pg.evaluate("!document.querySelector('meta[name=arena-build]')"))
    # --- 6. reversa: reemplazar sw.js por el de reversa y el index por la v0.7 desinstala la PWA de un celular que ya la tenía
    pg.goto(BASE + '?profile=mig&debug=1'); until(pg, SC + "==='menu'", 90000)
    shutil.copy(os.path.join(ROOT, 'scripts', 'pwa', 'sw-killswitch.js'), os.path.join(SITE, 'sw.js')); open(os.path.join(SITE, 'index.html'), 'wb').write(v07())
    pg.evaluate("navigator.serviceWorker.getRegistration('/arena-legends/').then(r=>r.update())")
    check('REVERSA: el service worker de reversa se da de baja y borra las cachés de la raíz', until(pg, "navigator.serviceWorker.getRegistration('/arena-legends/').then(r=>!r)", 30000) and until(pg, "caches.keys().then(k=>!k.some(x=>x.startsWith('arena:/arena-legends/:')))", 10000))
    pg.reload(); check('REVERSA: la raíz vuelve a mostrar la v0.7 (sin PWA) con el progreso intacto', until(pg, SC + "==='menu'", 90000) and pg.evaluate("!document.querySelector('meta[name=arena-build]')") and pg.evaluate("window.__META.profile.played") == 1)
    check('REVERSA: la copia de beta no se vio afectada', pg.evaluate("caches.keys().then(k=>k.some(x=>x.startsWith('arena:/arena-legends/beta/:')))"))
    check('sin errores de JavaScript durante toda la sesión', not errs, str(errs[:2]))
    br.close()
srv.shutdown(); shutil.rmtree(TMP, ignore_errors=True)
bad = [r for r in res if not r[1]]
print(f"\n{len(res) - len(bad)}/{len(res)} comprobaciones OK"); sys.exit(1 if bad else 0)
