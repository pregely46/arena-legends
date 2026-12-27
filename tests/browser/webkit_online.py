"""Modo online en WebKit (motor de Safari/iOS): dos clientes con perfil iPhone 14 horizontal, TOQUES reales, contra el servidor real de desarrollo.
Limitación: es WebKit de Linux (Playwright), NO dos iPhones reales: sin multitáctil real, sin audio, sin teclado nativo de iOS.
  npm run build && npm run build:server && python3 -I tests/browser/webkit_online.py
(sirve dist/ por HTTP en un puerto libre y arranca el servidor en el 8795)"""
import os, sys, subprocess, time, json, urllib.request, threading, http.server, socketserver
from playwright.sync_api import sync_playwright

ROOT = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..'))
PORT = 8795
res = []
def check(n, ok, i=''): res.append(bool(ok)); print('OK   ' if ok else 'FALLA', n, i)
SC = "(()=>{const s=window.__game.scene.getScenes(true);return s.length?s[0].scene.key:null})()"
ON = "window.__ONLINE"; FIGHT = "window.__game.scene.getScene('fight')"
def until(pg, js, t=40000):
    w = 0
    while w < t:
        try:
            if pg.evaluate(js): return True
        except Exception: pass
        pg.wait_for_timeout(150); w += 150
    return False
class Q(http.server.SimpleHTTPRequestHandler):
    def __init__(s, *a, **k): super().__init__(*a, directory=os.path.join(ROOT, 'dist'), **k)
    def log_message(s, *a): pass
socketserver.TCPServer.allow_reuse_address = True
web = socketserver.TCPServer(('127.0.0.1', 0), Q); WP = web.server_address[1]
threading.Thread(target=web.serve_forever, daemon=True).start()
env = dict(os.environ, PORT=str(PORT), NODE_ENV='development', LOG_LEVEL='silent', GUEST_COSMETICS='any')
srv = subprocess.Popen(['node', os.path.join(ROOT, 'server', 'dist', 'index.cjs')], env=env, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
try:
    for _ in range(50):
        try: json.load(urllib.request.urlopen(f'http://127.0.0.1:{PORT}/health', timeout=1)); break
        except Exception: time.sleep(0.2)
    URL = lambda prof, extra='': f"http://127.0.0.1:{WP}/index.html?profile={prof}&debug=1&server=ws://127.0.0.1:{PORT}{extra}"
    with sync_playwright() as p:
        b = p.webkit.launch()
        def newpage(prof, extra=''):
            ctx = b.new_context(**p.devices['iPhone 14 landscape'], locale='es-AR')
            pg = ctx.new_page(); logs = []
            pg.on('console', lambda m: logs.append(m.text[:160]) if m.type == 'error' and 'WebSocket' not in m.text and 'Failed to load' not in m.text else None)
            pg.on('pageerror', lambda e: logs.append('PAGEERROR ' + str(e)[:160]))
            pg.goto(URL(prof, extra), timeout=120000); pg.logs = logs
            until(pg, SC + "==='menu'", 90000)
            return pg
        def tap(pg, x, y):
            # coordenadas del juego (1280×720) → pantalla del iPhone
            r = pg.evaluate("(()=>{const c=document.querySelector('canvas').getBoundingClientRect();const g=window.__game.scale.gameSize;return [c.left,c.top,c.width/g.width,c.height/g.height]})()")
            pg.touchscreen.tap(r[0] + x * r[2], r[1] + y * r[3])
        A = newpage('wkA')
        check('WebKit iPhone: el menú arranca', A.evaluate(SC) == 'menu')
        tap(A, 1000, 548); A.wait_for_timeout(400); tap(A, 640, 478); A.wait_for_timeout(400); tap(A, 1000, 634)   # v0.10: modo Online del lobby → JUGAR
        check('tocar JUGAR ONLINE abre la pantalla online', until(A, SC + "==='online'"))
        check('conecta con el servidor real desde WebKit', until(A, ON + ".link==='open'", 30000))
        tap(A, 560, 296)
        check('tocar CREAR SALA crea la sala (código de 6)', until(A, SC + "==='room'") and A.evaluate(ON + ".room.code.length") == 6)
        code = A.evaluate(ON + ".room.code")
        # B abre el enlace de invitación (?room=CODE): entra directo al teclado de código con el código puesto
        B = newpage('wkB', f'&room={code}')
        check('el enlace de invitación abre online con el código cargado', until(B, SC + "==='online'", 30000))
        until(B, ON + ".link==='open'", 30000)
        until(B, "window.__game.scene.getScene('online').pad && window.__game.scene.getScene('online').pad.length>0", 15000)   # el teclado de código ya está abierto
        B.wait_for_timeout(600); B.keyboard.press('Enter')
        if not until(B, SC + "==='room'", 6000):
            print('DEBUG B:', B.evaluate(SC), B.evaluate("window.__game.scene.getScene('online').code"), B.evaluate(ON + ".link"), B.evaluate(ON + ".lastError||null"))
            B.screenshot(path=os.path.join(os.environ.get('SHOTS', '/tmp'), 'wk_debug_B.png'))
        okB = until(B, SC + "==='room'"); okA = until(A, ON + ".room && " + ON + ".room.players.length===2")
        check('B se une con el código del enlace', okB and okA, f'B en sala={okB} A ve 2={okA}')
        if not (okA and okB):
            print('DEBUG', B.evaluate(SC), A.evaluate(SC), A.evaluate("JSON.stringify(" + ON + ".room)"), B.evaluate("JSON.stringify(" + ON + ".room)"), flush=True)
        tap(A, 640, 650); tap(B, 640, 650)
        check('ambos tocan LISTO y empieza el combate en WebKit', until(A, SC + "==='fight' && !!" + FIGHT + ".orun", 40000) and until(B, SC + "==='fight' && !!" + FIGHT + ".orun", 40000))
        check('la cuenta atrás termina y se pelea', until(A, FIGHT + ".match.state==='fighting'", 25000) and until(B, FIGHT + ".match.state==='fighting'", 25000))
        x0 = A.evaluate(FIGHT + ".orun.pred.core.fighters[0].x")
        A.keyboard.down('ArrowRight'); A.wait_for_timeout(1200); A.keyboard.up('ArrowRight')
        x1 = A.evaluate(FIGHT + ".orun.pred.core.fighters[0].x")
        side = A.evaluate(FIGHT + ".orun.side")
        bx = B.evaluate(FIGHT + ".orun.pred.core.fighters[0].x")
        check('A se mueve y B lo ve moverse (servidor autoritativo)', abs(x1 - x0) > 40 and abs(bx - x1) < 80, f'A {x0:.0f}→{x1:.0f} · B ve a A en {bx:.0f}')
        A.evaluate(ON + ".send({t:'forfeit'})")
        check('el resultado del servidor llega a ambos', until(A, SC + "==='onlineResult'", 20000) and until(B, SC + "==='onlineResult'", 20000))
        check('mismo resultado en ambos clientes', A.evaluate(ON + ".end.id") == B.evaluate(ON + ".end.id") and A.evaluate(ON + ".end.result.winner") == B.evaluate(ON + ".end.result.winner"))
        errs = [l for l in A.logs + B.logs if 'audio device' not in l]   # Linux WebKit no tiene dispositivo de audio
        check('sin errores de consola en WebKit (salvo el dispositivo de audio)', not errs, str(errs[:3]))
        A.screenshot(path='/tmp/claude-0/s/554411137306/scratchpad/wk_online_result.png')
        b.close()
finally:
    srv.terminate(); web.shutdown()
print(f"---- {sum(res)}/{len(res)} comprobaciones correctas"); sys.exit(0 if all(res) else 1)
