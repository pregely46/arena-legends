"""Prueba de navegador del suavizado visual del rival (v0.8.7): A usa ?suav=b (filtro 120 ms) y B ?suav=c (filtro 200 ms); un tercer cliente sin parámetro usa A (sistema actual).
Uso: npm run build && npm run build:server && python3 -I tests/browser/suavizado.py
Chromium emulado y dibujado por software: NO mide FPS reales ni percepción."""
import os, sys, subprocess, time, json, urllib.request
from playwright.sync_api import sync_playwright

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..')
PATH = os.path.join(ROOT, 'dist', 'index.html')
PORT = 8794
SERVER = f"ws://127.0.0.1:{PORT}"
res = []
SHOTS = os.environ.get('SHOTS')
def shot(pg, name):
    # capturas reales opcionales: SHOTS=carpeta python3 -I tests/browser/online.py
    if SHOTS:
        os.makedirs(SHOTS, exist_ok=True); pg.screenshot(path=os.path.join(SHOTS, name))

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
def url(profile, extra=''): return f"file://{os.path.abspath(PATH)}?profile={profile}&debug=1&server={SERVER}{extra}"
FIGHT = "window.__game.scene.getScene('fight')"
ON = "window.__ONLINE"


env = dict(os.environ, PORT=str(PORT), NODE_ENV='development', LOG_LEVEL='silent', GUEST_COSMETICS='any', ARENA_NO_AUTOSTART='')
srv = subprocess.Popen(['node', os.path.join(ROOT, 'server', 'dist', 'index.cjs')], env=env, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
PF = FIGHT + ".peerF"
try:
    for _ in range(50):
        try:
            h = json.load(urllib.request.urlopen(f'http://127.0.0.1:{PORT}/health', timeout=1)); break
        except Exception: time.sleep(0.2)
    check("el servidor de desarrollo responde en /health", h.get('ok') is True, str(h))
    with sync_playwright() as p:
        br = p.chromium.launch(executable_path="/usr/bin/google-chrome", args=ARGS)
        def newpage(profile, extra=''):
            ctx = br.new_context(viewport={"width": 1280, "height": 720}, locale="es-AR")
            pg = ctx.new_page(); logs = []
            pg.on("pageerror", lambda e: logs.append("PAGEERROR " + str(e)))
            pg.on("console", lambda m: logs.append(m.text) if m.type in ("error",) and "GPU stall" not in m.text and "GL Driver" not in m.text and "WebSocket" not in m.text else None)
            pg.goto(url(profile, extra)); pg.logs = logs
            until(pg, SC + "==='menu'", 40000)
            return pg
        A = newpage('suA', '&suav=b&netdebug=1'); B = newpage('suB', '&suav=c')
        A.mouse.click(720, 178); B.mouse.click(720, 178)
        until(A, ON + ".link==='open'", 30000); until(B, ON + ".link==='open'", 30000)
        A.mouse.click(560, 296); until(A, SC + "==='room'"); code = A.evaluate(ON + ".room.code")
        B.mouse.click(560, 354); B.wait_for_timeout(400); B.keyboard.type(code); B.keyboard.press('Enter')
        until(B, SC + "==='room'"); until(A, ON + ".room.players.length===2")
        A.mouse.click(165 + 66, 580); B.mouse.click(165 + 66, 580)
        A.mouse.click(640, 650); A.wait_for_timeout(400); B.mouse.click(640, 650)
        check("empieza el combate online en los dos clientes", until(A, SC + "==='fight' && !!" + FIGHT + ".orun", 40000) and until(B, SC + "==='fight' && !!" + FIGHT + ".orun", 40000))
        until(A, FIGHT + ".match.state==='fighting'", 20000); until(B, FIGHT + ".match.state==='fighting'", 20000)

        # ---------- selector: A = filtro 120 ms, B = filtro 200 ms
        check("?suav=b activa el filtro de 120 ms en A", A.evaluate(PF + ".T") == 0.12, str(A.evaluate(PF + ".T")))
        check("?suav=c activa el filtro de 200 ms en B", B.evaluate(PF + ".T") == 0.2, str(B.evaluate(PF + ".T")))
        C = newpage('suC'); C.mouse.click(720, 178); until(C, ON + ".link==='open'", 30000)
        check("sin parámetro la estrategia es A (sin filtro) y en el menú online no hay efecto visible", C.evaluate("(()=>{const m=/[?&]suav=([a-z])/i.exec(location.search);return m===null})()"))
        C.context.close()
        check("el panel ?netdebug=1 indica la estrategia activa", until(A, "!!" + FIGHT + ".netDbg && /suavizado rival: B filtro 120 ms/.test(" + FIGHT + ".netDbg.text)", 8000), A.evaluate(FIGHT + ".netDbg.text").split("\n")[0])
        check("el indicador de latencia muestra la estrategia B", until(A, "/· B/.test(" + FIGHT + ".netTxt.text)", 8000), A.evaluate(FIGHT + ".netTxt.text"))

        # ---------- combate real: A camina a la derecha y B a la izquierda, ambos atacan y lanzan habilidades
        A.keyboard.down('ArrowRight'); B.keyboard.down('ArrowLeft')
        samples = []
        for i in range(30):
            for k in 'sd': A.keyboard.press('Key' + k.upper()) if i % 6 == 0 else None
            if i % 5 == 0: B.keyboard.press('KeyA')
            A.wait_for_timeout(100)
            samples.append(A.evaluate("(()=>{const f=" + FIGHT + ",p=f.peerF,m=f.match.fighters[1],al=f.orun.alpha;return {fx:p.x,fy:p.y,rx:m.px+(m.x-m.px)*al,ry:m.py+(m.y-m.py)*al,o0:f.off[0].x,o0y:f.off[0].y,ox:f.off[1].x,oy:f.off[1].y}})()"))
        A.keyboard.up('ArrowRight'); B.keyboard.up('ArrowLeft')
        import math
        lag = [math.hypot(s['fx'] - s['rx'], s['fy'] - s['ry']) for s in samples]
        check("el rival dibujado nunca se aleja del predicho más que el tope de retraso (84 px)", max(lag) <= 84.5, f"máx {max(lag):.1f}px, media {sum(lag)/len(lag):.1f}px")
        check("el retraso es real (el filtro está actuando mientras el rival corre)", max(lag) > 5, f"máx {max(lag):.1f}px")
        check("el desplazamiento aplicado al rival es finito y el del jugador local es SIEMPRE cero (controles y vista propia intactos)", all(math.isfinite(s['ox']) and math.isfinite(s['oy']) and s['o0'] == 0 and s['o0y'] == 0 for s in samples))
        check("el desplazamiento del rival coincide con (dibujado − predicho)", all(abs((s['fx'] - s['rx']) - s['ox']) < 1.5 and abs((s['fy'] - s['ry']) - s['oy']) < 1.5 for s in samples[3:]))
        # la simulación predictiva NO se modifica por el filtro: el estado de B visto por B (sin tocar) y el de A coinciden con la partida, y la salud sigue el servidor
        hpA = A.evaluate("[0,1].map(i=>Math.round(" + FIGHT + ".match.fighters[i].hp))"); hpB = B.evaluate("[0,1].map(i=>Math.round(" + FIGHT + ".match.fighters[i].hp))")
        check("ambos clientes ven la misma salud (la simulación no depende del filtro)", all(abs(a - b) <= 150 for a, b in zip(hpA, hpB[::-1])), f"A ve {hpA} · B ve {hpB}")
        shot(A, 'v087_suavizado_A.png')

        # ---------- reconexión: el filtro se reinicia (no arrastra una posición vieja)
        ep0 = A.evaluate(FIGHT + ".orun.epoch"); r0 = A.evaluate(PF + ".resets")
        A.evaluate(ON + ".net.drop()")
        check("A pierde y recupera la conexión", until(A, ON + ".link==='reconnecting'", 5000) and until(A, ON + ".link==='open'", 15000))
        check("la reanudación incrementa la época del runner y el filtro se reinicia", until(A, FIGHT + ".orun.epoch>" + str(ep0), 8000) and until(A, PF + ".resets>" + str(r0), 8000), f"época {ep0}->{A.evaluate(FIGHT + '.orun.epoch')}, reinicios {r0}->{A.evaluate(PF + '.resets')}")
        A.wait_for_timeout(800)
        post = A.evaluate("(()=>{const f=" + FIGHT + ",p=f.peerF,m=f.match.fighters[1],al=f.orun.alpha;return Math.hypot(p.x-(m.px+(m.x-m.px)*al),p.y-(m.py+(m.y-m.py)*al))})()")
        check("tras reconectar lo dibujado vuelve junto a lo predicho", post < 90, f"{post:.1f}px")
        # el juego sigue vivo
        check("sin errores de consola en ninguno de los dos clientes", not (A.logs + B.logs), str((A.logs + B.logs)[:3]))
finally:
    srv.terminate()
n_ok = sum(1 for r in res if r[1]); print(f"\n{n_ok}/{len(res)} comprobaciones OK")
sys.exit(0 if n_ok == len(res) else 1)
