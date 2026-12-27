"""Prueba del multijugador contra el servidor REAL (Render) usando la página PÚBLICA publicada (así el origen es el legítimo: https://pregely46.github.io,
sin tocar el control de origen del servidor). Dos clientes invitados independientes: sala privada con código, Mago vs Mago, combate, movimiento, latencia.
Uso: python3 -I tests/browser/online_real.py [https://pregely46.github.io/arena-legends/]      (necesita red hacia GitHub Pages y Render)
Crea 1 sala privada y 1 partida corta de invitados (no usa cuentas ni clasificatoria; no toca economía ni ranking). Renderizado por software: no mide FPS."""
import sys, json, time
from playwright.sync_api import sync_playwright

BASE = (sys.argv[1] if len(sys.argv) > 1 else 'https://pregely46.github.io/arena-legends/').rstrip('/') + '/'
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
FIGHT = "window.__game.scene.getScene('fight')"; ON = "window.__ONLINE"
ARGS = ["--use-angle=swiftshader","--enable-unsafe-swiftshader","--ignore-gpu-blocklist","--enable-webgl","--no-sandbox","--autoplay-policy=no-user-gesture-required"]
stamp = str(int(time.time()))[-6:]
with sync_playwright() as p:
    br = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=ARGS)
    def newpage(profile):
        ctx = br.new_context(viewport={'width': 1280, 'height': 720}, locale='es-AR'); pg = ctx.new_page(); pg.errs = []
        pg.on('pageerror', lambda e: pg.errs.append(str(e)))
        pg.goto(f'{BASE}?profile={profile}&debug=1'); until(pg, SC + "==='menu'", 120000); return pg
    A = newpage('real' + stamp + 'a'); B = newpage('real' + stamp + 'b')
    check('la página pública carga y abre el menú en dos clientes', A.evaluate(SC) == 'menu' and B.evaluate(SC) == 'menu')
    build = A.evaluate("document.querySelector('meta[name=arena-build]').content"); check('versión servida', build.startswith('v0.9.0'), build)
    A.mouse.click(720, 178); B.mouse.click(720, 178)
    check('«Jugar online» abre la pantalla online', until(A, SC + "==='online'") and until(B, SC + "==='online'"))
    check('ambos se conectan al servidor REAL (wss, sesión de invitado)', until(A, ON + ".link==='open'", 90000) and until(B, ON + ".link==='open'", 90000) and A.evaluate(ON + ".me.guest") is True)
    A.mouse.click(560, 296)
    check('A crea una sala privada', until(A, SC + "==='room'", 20000) and A.evaluate(ON + ".room.code.length") == 6)
    code = A.evaluate(ON + ".room.code")
    B.mouse.click(560, 354); B.wait_for_timeout(400); B.keyboard.type(code); B.keyboard.press('Enter')
    check('B se une con el código', until(B, SC + "==='room'", 20000) and until(A, ON + ".room && " + ON + ".room.players.length===2", 20000))
    A.mouse.click(165 + 66, 580); B.mouse.click(165 + 66, 580)
    check('ambos eligen Mago y el servidor lo refleja', until(A, ON + ".room.players.every(p=>p.cls==='mage')") and until(B, ON + ".room.players.every(p=>p.cls==='mage')"))
    A.mouse.click(640, 650); B.mouse.click(640, 650)
    check('con ambos listos empieza el combate en los dos', until(A, SC + "==='fight' && !!" + FIGHT + ".orun", 60000) and until(B, SC + "==='fight' && !!" + FIGHT + ".orun", 60000))
    check('lados distintos y misma partida', A.evaluate(FIGHT + ".orun.side") != B.evaluate(FIGHT + ".orun.side") and A.evaluate(ON + ".start.info.id") == B.evaluate(ON + ".start.info.id"))
    check('termina la cuenta atrás y se pelea', until(A, FIGHT + ".match.state==='fighting'", 30000) and until(B, FIGHT + ".match.state==='fighting'", 30000))
    ax0 = A.evaluate(FIGHT + ".orun.pred.core.fighters[0].x"); bx0 = B.evaluate(FIGHT + ".orun.pred.core.fighters[1].x")
    A.keyboard.down('ArrowRight'); B.keyboard.down('ArrowLeft'); A.wait_for_timeout(2000)
    ax1 = A.evaluate(FIGHT + ".orun.pred.core.fighters[0].x"); bx1 = B.evaluate(FIGHT + ".orun.pred.core.fighters[1].x")
    check('A mueve a su luchador a la derecha (autoridad del servidor real)', ax1 > ax0 + 80, f'{ax0:.0f}->{ax1:.0f}')
    check('B mueve a su luchador a la izquierda', bx1 < bx0 - 80, f'{bx0:.0f}->{bx1:.0f}')
    A.keyboard.up('ArrowRight'); B.keyboard.up('ArrowLeft'); A.wait_for_timeout(600)
    sa = A.evaluate(FIGHT + ".orun.pred.core.fighters[0].x"); sb = B.evaluate(FIGHT + ".orun.pred.core.fighters[0].x")
    check('ambos ven al luchador de A en la misma zona', abs(sa - sb) < 120, f'A={sa:.0f} visto por B={sb:.0f}')
    rtt = A.evaluate("window.__ONLINE.rtt ?? null") if A.evaluate("typeof window.__ONLINE.rtt") != 'undefined' else None
    txt = A.evaluate("(" + FIGHT + ".netTxt&&" + FIGHT + ".netTxt.text)||''")
    check('el HUD muestra la latencia real', 'ms' in txt, f'{txt!r} rtt={rtt}')
    check('sin errores de JavaScript en ninguno de los dos', not A.errs and not B.errs, str((A.errs + B.errs)[:2]))
    br.close()
bad = [r for r in res if not r[1]]
print(f"\n{len(res) - len(bad)}/{len(res)} comprobaciones OK"); sys.exit(1 if bad else 0)
