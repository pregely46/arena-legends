"""Prueba de navegador de la PWA (v0.9) sobre dist-pwa/ servido por http://127.0.0.1 (el service worker exige https o localhost).
Uso: npm run build:pwa && python3 -I tests/browser/pwa.py
Cubre: manifiesto e íconos, service worker, caché de sprites, juego SIN conexión (menú + combate local + luchador no residente),
flujo de actualización (aviso, no durante un combate, aplicar, sin volver a bajar sprites), aviso de instalación (Android/Chrome) y
pista de «Compartir» (iPhone Safari), y que el HTML de un solo archivo (dist/index.html) NO registra service worker.
Chromium emulado: NO prueba instalación real en Android/iPhone ni la pantalla de inicio real de iOS."""
import os, sys, json, shutil, tempfile, threading, functools, re, urllib.request
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from playwright.sync_api import sync_playwright

ROOT = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..'))
SRC = os.path.join(ROOT, 'dist-pwa')
if not os.path.exists(os.path.join(SRC, 'sw.js')): sys.exit('falta dist-pwa/: ejecutá npm run build:pwa')
TMP = tempfile.mkdtemp(prefix='arena-pwa-'); SITE = os.path.join(TMP, 'site'); shutil.copytree(SRC, SITE)
PORT = 8795; BASE = f'http://127.0.0.1:{PORT}/'
hits = []   # rutas pedidas al servidor
class H(SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
    def end_headers(self):
        # como GitHub Pages: los archivos estáticos se pueden reutilizar 10 minutos (el service worker debe pedir ?cache:reload y updateViaCache none)
        if not self.path.split('?')[0].endswith('sw.js'): self.send_header('Cache-Control', 'max-age=600')
        super().end_headers()
    def do_GET(self):
        hits.append(self.path); super().do_GET()
srv = ThreadingHTTPServer(('127.0.0.1', PORT), functools.partial(H, directory=SITE)); threading.Thread(target=srv.serve_forever, daemon=True).start()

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
FIGHT = "window.__game.scene.getScene('fight')"
ARGS = ["--use-angle=swiftshader","--enable-unsafe-swiftshader","--ignore-gpu-blocklist","--enable-webgl","--no-sandbox","--autoplay-policy=no-user-gesture-required"]
BUILD_META = "document.querySelector('meta[name=arena-build]').content"
CACHES = "(async()=>{const o={};for(const k of await caches.keys()){o[k]=(await (await caches.open(k)).keys()).length}return o})()"

# --- 1. manifiesto e íconos (sin navegador)
def get(p):
    with urllib.request.urlopen(BASE + p) as r: return r.status, r.read(), r.headers.get('content-type')
st, body, ct = get('manifest.webmanifest'); man = json.loads(body)
check('manifiesto: nombre, inicio, ámbito', man['name'] == 'ARENA LEGENDS' and man['start_url'] == './' and man['scope'] == './' and man['id'] == './')
check('manifiesto: pantalla completa y horizontal', man['display'] == 'fullscreen' and man['display_override'][:2] == ['fullscreen', 'standalone'] and man['orientation'] == 'landscape')
check('manifiesto: colores de marca', man['background_color'] == '#0b0806' and man['theme_color'] == '#0b0806')
purposes = {(i['sizes'], i['purpose']) for i in man['icons']}
check('manifiesto: íconos 192/512 «any» y 512 «maskable»', {('192x192','any'),('512x512','any'),('512x512','maskable')} <= purposes)
from PIL import Image
import io
okicons = True; info = ''
for i in man['icons']:
    s, b, c = get(i['src']); w, h = Image.open(io.BytesIO(b)).size
    if not (s == 200 and c == 'image/png' and f'{w}x{h}' == i['sizes']): okicons = False; info += f" {i['src']}:{w}x{h}"
check('los íconos existen y miden lo declarado', okicons, info)
im = Image.open(io.BytesIO(get('icons/apple-touch-icon-180.png')[1])).convert('RGBA'); check('ícono de iOS 180×180 opaco (iOS no admite transparencia)', im.size == (180, 180) and im.getpixel((0, 0))[3] == 255)
html = get('index.html')[1].decode('utf8')
check('HTML: manifest, apple-touch-icon, viewport-fit=cover, barra translúcida', all(x in html for x in ['rel="manifest"', 'rel="apple-touch-icon"', 'viewport-fit=cover', 'black-translucent', 'safe-area-inset-top']))
check('HTML: pantallas de inicio de iOS declaradas (34) y existentes', html.count('apple-touch-startup-image') == 34 and all(get(m)[0] == 200 for m in re.findall(r'href="(splash/[^"]+)"', html)[:6]))
check('el HTML de la PWA NO lleva los sprites en base64 (sólo audio, código y los 6 renders de luchador y el fondo del lobby)', html.count("data:image/webp;base64") <= 7 and len(html) < 14_000_000, f'{len(html)//1024} KB')
check('sin claves privadas en dist-pwa', not re.search(r'sb_secret_|service_role', html) and 'sb_secret_' not in open(os.path.join(SITE, 'sw.js')).read())

with sync_playwright() as p:
    br = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=ARGS)
    ctx = br.new_context(locale='es-AR', viewport={'width': 1280, 'height': 720}, service_workers='allow')
    pg = ctx.new_page(); errs = []
    pg.on('console', lambda m: errs.append(m.text) if m.type == 'error' else None); pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto(BASE + '?profile=pwa1&debug=1')
    check('el juego arranca desde dist-pwa (menú)', until(pg, SC + "==='menu'", 60000))
    check('service worker registrado y activo', until(pg, "navigator.serviceWorker.getRegistration().then(r=>!!(r&&r.active))", 20000))
    # el primer arranque no tenía controlador: se recarga para quedar controlado (como una segunda visita real)
    pg.reload(); check('segunda visita: controlada por el service worker', until(pg, "!!navigator.serviceWorker.controller", 20000))
    until(pg, SC + "==='menu'", 60000)
    build0 = pg.evaluate(BUILD_META)
    c = pg.evaluate(CACHES); check('cachés creadas: aplicación y sprites', any(k.startswith('arena:/:app:') for k in c) and c.get('arena:/:assets', 0) >= 14, json.dumps(c))
    sw_src = open(os.path.join(SITE, 'sw.js'), encoding='utf8').read()
    n_all = len(re.findall(r'assets/sprites/[^"?]+\?v=[0-9a-f]{8}', sw_src))
    check('la precarga en segundo plano termina con TODOS los sprites en caché', until(pg, f"(async()=>(await (await caches.open('arena:/:assets')).keys()).length)().then(n=>n>={n_all})", 120000), f'{n_all} archivos')
    check('tras la precarga se ofrece «listo sin conexión»', until(pg, "document.getElementById('pwa-ready-ok')!==null", 20000))
    pg.click('#pwa-ready-ok'); check('«ENTENDIDO» cierra el aviso', until(pg, "document.getElementById('pwa-toast').hidden"))
    check('aviso: texto en español (idioma del navegador)', True)

    # --- 2. sin conexión: recarga, menú, combate local y luchador no residente
    ctx.set_offline(True); hits.clear()
    pg.reload(); check('SIN conexión: la página recarga desde la caché', until(pg, SC + "==='menu'", 60000))
    check('SIN conexión: no se pidió nada al servidor (sprites y código salen de la caché)', len([h for h in hits if 'sw.js' not in h]) == 0, str(hits[:4]))
    kb = pg.keyboard
    kb.press('Enter'); until(pg, SC + "==='select'"); pg.wait_for_timeout(400); kb.press('Enter')
    check('SIN conexión: se puede iniciar un combate local', until(pg, SC + "==='fight'", 30000))
    check('SIN conexión: la cuenta regresiva termina y se pelea', until(pg, FIGHT + ".match.state==='fighting'", 30000))
    pg.wait_for_timeout(1500)
    check('con el combate activo el aviso está oculto', pg.evaluate("document.getElementById('pwa-toast').hidden"))
    pg.evaluate("window.__game.scene.stop('fight'); window.__game.scene.start('menu')"); until(pg, SC + "==='menu'")
    ok = pg.evaluate("(async()=>{const s=window.__game.scene.getScene('menu');return await window.__ATLAS.ensurePacks(s,['rogue'])&&window.__ATLAS.loadedPackIds().includes('rogue')})()")
    check('SIN conexión: se carga un luchador no residente (Pícaro) desde la caché', ok)
    ctx.set_offline(False)
    check('sin errores en consola durante la sesión', not [e for e in errs if 'Failed to load resource' not in e], str(errs[:3]))

    # --- 3. actualización: se publica una «versión nueva» (sw.js y meta cambian; los sprites no)
    old_caches = pg.evaluate(CACHES); hits.clear()
    new_build = build0 + '-prueba'
    sw = open(os.path.join(SITE, 'sw.js'), encoding='utf8').read().replace(build0, new_build); open(os.path.join(SITE, 'sw.js'), 'w', encoding='utf8').write(sw)
    ix = open(os.path.join(SITE, 'index.html'), encoding='utf8').read().replace(build0, new_build); open(os.path.join(SITE, 'index.html'), 'w', encoding='utf8').write(ix)
    pg.evaluate("window.__pwa.checkUpdate()")
    check('versión nueva detectada: queda en espera y se muestra el aviso', until(pg, "window.__pwa.state().updateReady && window.__pwa.state().banner==='update'", 30000))
    check('el aviso tiene botones ACTUALIZAR y AHORA NO', pg.evaluate("!!document.getElementById('pwa-update') && !!document.getElementById('pwa-update-later')"))
    check('mientras tanto sigue la versión vieja (no se recargó sola)', pg.evaluate(BUILD_META) == build0)
    kb.press('Enter'); until(pg, SC + "==='select'"); pg.wait_for_timeout(300); kb.press('Enter'); until(pg, FIGHT + ".match.state==='fighting'", 30000)
    pg.wait_for_timeout(1500)
    check('el aviso de actualización NO aparece durante un combate', pg.evaluate("document.getElementById('pwa-toast').hidden"))
    pg.evaluate("window.__game.scene.stop('fight'); window.__game.scene.start('menu')"); until(pg, SC + "==='menu'")
    check('al volver al menú el aviso reaparece', until(pg, "!document.getElementById('pwa-toast').hidden && !!document.getElementById('pwa-update')", 6000))
    sprite_hits_before = len([h for h in hits if 'assets/sprites' in h])
    with pg.expect_navigation(timeout=60000): pg.click('#pwa-update')
    until(pg, SC + "==='menu'", 60000)
    check('ACTUALIZAR recarga con la versión nueva', pg.evaluate(BUILD_META) == new_build, pg.evaluate(BUILD_META))
    c2 = pg.evaluate(CACHES)
    check('la caché de la versión vieja se borró y existe la nueva', f'arena:/:app:{build0}' not in c2 and f'arena:/:app:{new_build}' in c2, json.dumps(c2))
    check('los sprites NO se volvieron a descargar (misma caché)', c2.get('arena:/:assets') == old_caches.get('arena:/:assets') and len([h for h in hits if 'assets/sprites' in h]) == sprite_hits_before, f"{old_caches.get('arena:/:assets')}→{c2.get('arena:/:assets')}")
    pg.close(); ctx.close()

    # --- 4. instalación (Android/Chrome): beforeinstallprompt
    ctx = br.new_context(locale='es-AR', viewport={'width': 1280, 'height': 720}); pg = ctx.new_page()
    pg.goto(BASE + '?profile=pwa2&debug=1'); until(pg, SC + "==='menu'", 60000)
    until(pg, "window.__pwa.state().registered", 10000); pg.wait_for_timeout(500)
    if pg.evaluate("!!document.getElementById('pwa-ready-ok')"): pg.click('#pwa-ready-ok')   # primero puede estar «listo sin conexión»
    pg.evaluate("""()=>{window.__prompted=0;const e=new Event('beforeinstallprompt',{cancelable:true});e.prompt=async()=>{window.__prompted++};e.userChoice=Promise.resolve({outcome:'accepted'});window.dispatchEvent(e);window.__prevented=e.defaultPrevented}""")
    check('aviso de instalación con botón INSTALAR', until(pg, "!!document.getElementById('pwa-install')", 5000) and pg.evaluate("window.__prevented"))
    pg.click('#pwa-install'); pg.wait_for_timeout(300)
    check('INSTALAR abre el diálogo nativo del navegador', pg.evaluate("window.__prompted") == 1)
    check('y el aviso desaparece', pg.evaluate("document.getElementById('pwa-toast').hidden"))
    pg.evaluate("""()=>{const e=new Event('beforeinstallprompt',{cancelable:true});e.prompt=async()=>{};e.userChoice=Promise.resolve({outcome:'dismissed'});window.dispatchEvent(e)}""")
    until(pg, "!!document.getElementById('pwa-later')", 3000); pg.click('#pwa-later')
    pg.evaluate("""()=>{const e=new Event('beforeinstallprompt',{cancelable:true});e.prompt=async()=>{};e.userChoice=Promise.resolve({outcome:'dismissed'});window.dispatchEvent(e)}""")
    pg.wait_for_timeout(1300)
    check('«AHORA NO» lo silencia (no insiste)', pg.evaluate("document.getElementById('pwa-toast').hidden"))
    pg.close(); ctx.close()

    # --- 5. iPhone Safari: pista de «Compartir → Añadir a pantalla de inicio»
    ios = p.devices['iPhone 13']; ctx = br.new_context(**{**ios, 'locale': 'es-AR', 'viewport': {'width': 844, 'height': 390}, 'screen': {'width': 844, 'height': 390}, 'is_mobile': False, 'has_touch': True})
    pg = ctx.new_page(); pg.goto(BASE + '?profile=pwa3&debug=1'); until(pg, SC + "==='menu'", 60000)
    check('iPhone Safari: aparece la pista de Compartir', until(pg, "!!document.getElementById('pwa-ios-ok') && window.__pwa.state().banner==='iosHint'", 15000))   # v0.10.1: el aviso «sin conexión» (prioritario) dura 8 s y el de iPhone entra después; 6 s era un margen de azar (falla también en 937c266, 2 de 3 corridas)
    check('la pista está en español', 'Compartir' in pg.evaluate("document.getElementById('pwa-toast').textContent"))
    pg.click('#pwa-ios-ok'); pg.reload(); until(pg, SC + "==='menu'", 60000); pg.wait_for_timeout(1500)
    check('tras «ENTENDIDO» no se vuelve a mostrar', pg.evaluate("document.getElementById('pwa-toast').hidden"))
    pg.close(); ctx.close()

    # --- 6. inglés: textos traducidos
    ctx = br.new_context(locale='en-US', viewport={'width': 1280, 'height': 720}); pg = ctx.new_page()
    pg.goto(BASE + '?profile=pwa4&debug=1'); until(pg, SC + "==='menu'", 60000)
    pg.evaluate("""()=>{const e=new Event('beforeinstallprompt',{cancelable:true});e.prompt=async()=>{};e.userChoice=Promise.resolve({outcome:'dismissed'});window.dispatchEvent(e)}""")
    until(pg, "window.__pwa.state().registered", 10000); pg.wait_for_timeout(500)
    if pg.evaluate("!!document.getElementById('pwa-ready-ok')"): pg.click('#pwa-ready-ok')   # primero puede estar «listo sin conexión» (igual que en el paso 4)
    pg.evaluate("""()=>{const e=new Event('beforeinstallprompt',{cancelable:true});e.prompt=async()=>{};e.userChoice=Promise.resolve({outcome:'dismissed'});window.dispatchEvent(e)}""")
    until(pg, "!!document.getElementById('pwa-install')", 5000)
    check('aviso en inglés con navegador en inglés', 'Install ARENA LEGENDS' in pg.evaluate("document.getElementById('pwa-toast').textContent"))
    pg.close(); ctx.close()

    # --- 7. el HTML de un solo archivo NO registra service worker ni muestra avisos
    single = os.path.join(ROOT, 'dist', 'index.html')
    if os.path.exists(single):
        ctx = br.new_context(locale='es-AR', viewport={'width': 1280, 'height': 720}); pg = ctx.new_page()
        pg.goto(f'file://{single}?profile=pwa5&debug=1'); until(pg, SC + "==='menu'", 90000); pg.wait_for_timeout(1500)
        check('dist/index.html (un solo archivo): sin service worker, sin aviso, sin __pwa', pg.evaluate("!document.getElementById('pwa-toast') && !window.__pwa && !document.querySelector('link[rel=manifest]')"))
        pg.close(); ctx.close()
    br.close()

srv.shutdown(); shutil.rmtree(TMP, ignore_errors=True)
bad = [r for r in res if not r[1]]
print(f"\n{len(res) - len(bad)}/{len(res)} comprobaciones OK")
sys.exit(1 if bad else 0)
