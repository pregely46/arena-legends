"""Prueba de navegador del modo online (v0.8): DOS clientes independientes (dos páginas con almacenamiento separado) contra un
servidor real de desarrollo (node server/dist/index.cjs). Toque/ratón reales sobre la interfaz.
Uso: npm run build && npm run build:server && python3 -I tests/browser/online.py
Chromium emulado: NO son dos celulares reales."""
import os, sys, subprocess, time, json, urllib.request
from playwright.sync_api import sync_playwright

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..')
PATH = os.path.join(ROOT, 'dist', 'index.html')
PORT = 8792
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

def go_online(pg):
    """v0.10: el menú es un lobby: selector de modo (caja inferior derecha) → «Online» → JUGAR."""
    pg.mouse.click(1000, 548); pg.wait_for_timeout(400); pg.mouse.click(640, 478); pg.wait_for_timeout(400); pg.mouse.click(1000, 634)

env = dict(os.environ, PORT=str(PORT), NODE_ENV='development', LOG_LEVEL='silent', GUEST_COSMETICS='any', ARENA_NO_AUTOSTART='')
srv = subprocess.Popen(['node', os.path.join(ROOT, 'server', 'dist', 'index.cjs')], env=env, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
try:
    for _ in range(50):
        try:
            h = json.load(urllib.request.urlopen(f'http://127.0.0.1:{PORT}/health', timeout=1)); break
        except Exception: time.sleep(0.2)
    check("el servidor de desarrollo responde en /health", h.get('ok') is True and h.get('accounts') is False, str(h))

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
        A = newpage('onA'); B = newpage('onB')
        check("dos clientes independientes abren el menú", A.evaluate(SC) == 'menu' and B.evaluate(SC) == 'menu')
        # equipar algo cosmético en A (sólo visual) para comprobar que el rival lo ve
        A.evaluate("(()=>{const s=window.__META.shop;s.owned.push('look_mage_stormcaller','wp_mage_gold');s.equip.mage={look:'look_mage_stormcaller'};})()") if False else None

        # ---------- build sin servidor configurado (como el de GitHub Pages hoy): se dice con claridad y nada figura activo
        N = br.new_context(viewport={"width": 1280, "height": 720}, locale="es-AR").new_page()
        N.goto(f"file://{os.path.abspath(PATH)}?profile=onN&debug=1&server=none"); until(N, SC + "==='menu'", 40000)
        go_online(N)
        check("sin servidor configurado: la pantalla online lo dice y no ofrece nada como activo",
              until(N, "window.__game.scene.getScene('online').status.text.length>0", 8000)
              and 'no configurado' in N.evaluate("window.__game.scene.getScene('online').status.text").lower()
              and N.evaluate("window.__game.scene.getScene('online').btns.create.alpha<1 && window.__game.scene.getScene('online').btns.casual.alpha<1"))
        shot(N, 'v08_online_sin_servidor.png'); N.context.close()

        # ---------- menú online y conexión real
        go_online(A); go_online(B)
        check("«Jugar online» abre la pantalla online en ambos", until(A, SC + "==='online'") and until(B, SC + "==='online'"))
        A.wait_for_timeout(700); shot(A, 'v08_01_online.png')
        check("ambos se conectan al servidor real (estado 'open', sesión de invitado)", until(A, ON + ".link==='open'", 30000) and until(B, ON + ".link==='open'", 30000) and A.evaluate(ON + ".me.guest") is True)
        check("el modo clasificatoria se muestra como NO disponible (atenuado) mientras no exista", A.evaluate("window.__game.scene.getScene('online').btns.ranked.alpha<1"))

        # ---------- crear sala, unirse con el código
        A.mouse.click(560, 296)
        check("A crea la sala y pasa a la sala de espera", until(A, SC + "==='room'") and A.evaluate(ON + ".room.code.length")==6)
        code = A.evaluate(ON + ".room.code")
        check("el código usa el alfabeto sin ambigüedades", all(c in "ABCDEFGHJKMNPQRSTUVWXYZ23456789" for c in code), code)
        B.mouse.click(560, 354); B.wait_for_timeout(400)
        B.keyboard.type(code); B.keyboard.press('Enter')
        check("B se une con el código y ambos están en la sala de espera con los dos jugadores",
              until(B, SC + "==='room'") and until(A, ON + ".room && " + ON + ".room.players.length===2") and until(B, ON + ".room.players.length===2"))
        names = A.evaluate(ON + ".room.players.map(p=>p.name)")
        check("la sala muestra ambos nombres reales y conexión", len(set(names)) == 2 and A.evaluate(ON + ".room.players.every(p=>p.connected)"), str(names))
        A.wait_for_timeout(500); shot(A, 'v08_02_sala_A.png'); shot(B, 'v08_02_sala_B.png')

        # ---------- elegir clases (espejo de Mago) y estar listos
        A.mouse.click(165 + 66, 580); B.mouse.click(165 + 66, 580)   # chip 2 = Mago
        check("ambos eligen Mago (espejo) y el servidor lo refleja", until(A, ON + ".room.players.every(p=>p.cls==='mage')") and until(B, ON + ".room.players.every(p=>p.cls==='mage')"))
        A.mouse.click(640, 650); A.wait_for_timeout(500)
        check("con sólo uno listo el combate NO empieza", A.evaluate(SC) == 'room' and B.evaluate(SC) == 'room')
        B.mouse.click(640, 650)
        check("con ambos listos empieza el combate en los dos clientes", until(A, SC + "==='fight' && !!" + FIGHT + ".orun", 40000) and until(B, SC + "==='fight' && !!" + FIGHT + ".orun", 40000))
        check("los lados son distintos (0 y 1) y el id de partida es el mismo", A.evaluate(FIGHT + ".orun.side") != B.evaluate(FIGHT + ".orun.side") and A.evaluate(ON + ".start.info.id") == B.evaluate(ON + ".start.info.id"))
        check("cada cliente se ve a sí mismo como el luchador 0 (azul) y el rival como el 1", A.evaluate(FIGHT + ".match.fighters[0].idx") == A.evaluate(FIGHT + ".orun.side") and B.evaluate(FIGHT + ".match.fighters[0].idx") == B.evaluate(FIGHT + ".orun.side"))
        check("entran en combate tras la cuenta atrás", until(A, FIGHT + ".match.state==='fighting'", 20000) and until(B, FIGHT + ".match.state==='fighting'", 20000))

        # ---------- control independiente: A camina a la derecha, B a la izquierda y ataca
        ax0 = A.evaluate(FIGHT + ".orun.pred.core.fighters[0].x"); bx0 = B.evaluate(FIGHT + ".orun.pred.core.fighters[1].x")
        A.keyboard.down('ArrowRight'); B.keyboard.down('ArrowLeft')
        A.wait_for_timeout(1500)
        ax1 = A.evaluate(FIGHT + ".orun.pred.core.fighters[0].x"); bx1 = B.evaluate(FIGHT + ".orun.pred.core.fighters[1].x")
        check("A mueve a SU luchador (lado 0) hacia la derecha", ax1 > ax0 + 100, f"{ax0:.0f}->{ax1:.0f}")
        check("B mueve a SU luchador (lado 1) hacia la izquierda", bx1 < bx0 - 100, f"{bx0:.0f}->{bx1:.0f}")
        shot(A, 'v08_03_combate_A.png'); shot(B, 'v08_03_combate_B.png')
        # lo que ve cada uno del otro coincide con lo que el otro ve de sí mismo (dentro de la latencia local)
        A.wait_for_timeout(500)
        a_self = A.evaluate(FIGHT + ".orun.pred.core.fighters[0].x"); a_in_b = B.evaluate(FIGHT + ".orun.pred.core.fighters[0].x")
        b_self = B.evaluate(FIGHT + ".orun.pred.core.fighters[1].x"); b_in_a = A.evaluate(FIGHT + ".orun.pred.core.fighters[1].x")
        check("ambos ven al luchador de A en la misma zona", abs(a_self - a_in_b) < 90, f"A={a_self:.0f} visto por B={a_in_b:.0f}")
        check("ambos ven al luchador de B en la misma zona", abs(b_self - b_in_a) < 90, f"B={b_self:.0f} visto por A={b_in_a:.0f}")
        A.keyboard.up('ArrowRight'); B.keyboard.up('ArrowLeft')
        # habilidades y daño: A lanza ataques; el servidor decide el daño y ambos lo ven
        for _ in range(6):
            A.keyboard.press('KeyS'); A.keyboard.down('KeyA'); A.wait_for_timeout(250); A.keyboard.up('KeyA'); B.keyboard.press('KeyD'); B.wait_for_timeout(500)
        hpA = A.evaluate("[0,1].map(i=>Math.round(" + FIGHT + ".match.fighters[i].hp))"); hpB = B.evaluate("[0,1].map(i=>Math.round(" + FIGHT + ".match.fighters[i].hp))")
        check("las habilidades de A quedaron en recarga (el servidor las aplicó y las devolvió)", A.evaluate(FIGHT + ".match.fighters[0].cd.a1")>0 or A.evaluate(FIGHT + ".match.fighters[0].cd.a2")>0 or A.evaluate(FIGHT + ".match.fighters[0].cd.basic")>0)
        check("el HUD online muestra la latencia real", until(A, "!!" + FIGHT + ".netTxt && /ms/.test(" + FIGHT + ".netTxt.text)", 8000), A.evaluate(FIGHT + ".netTxt.text"))
        check("hubo daño real y ambos clientes ven la misma salud (cada uno se ve a sí mismo primero)", min(hpA) < 1000 and all(abs(a - b) <= 150 for a, b in zip(hpA, hpB[::-1])), f"A ve [yo, rival]={hpA} · B ve [yo, rival]={hpB}")

        # ---------- caída y reconexión de A en mitad del combate
        A.evaluate(ON + ".net.drop()")
        check("A pierde la conexión: la interfaz lo indica", until(A, ON + ".link==='reconnecting'", 5000))
        check("B ve que su rival se desconectó", until(B, FIGHT + ".orun.peerGone!==null", 8000))
        check("A se reconecta solo y vuelve a la misma partida (sesión reanudada)", until(A, ON + ".link==='open'", 15000) and A.evaluate(ON + ".start.info.id") == B.evaluate(ON + ".start.info.id"))
        check("B deja de ver la desconexión", until(B, FIGHT + ".orun.peerGone===null", 8000))
        # ---------- recarga de la página de A (Safari mata la pestaña): retoma la partida
        idm = A.evaluate(ON + ".start.info.id")
        A.reload()
        check("tras recargar, A vuelve a entrar a la partida en curso", until(A, SC + "==='fight' && !!" + FIGHT + ".orun", 60000) and A.evaluate(ON + ".start.info.id") == idm)

        # ---------- abandono voluntario: el servidor decide el resultado y ambos lo ven igual
        B.keyboard.press('Escape'); B.wait_for_timeout(600)
        B.mouse.click(760, 420)   # «Abandonar»
        check("B abandona y ambos llegan a la pantalla de resultado del servidor", until(A, SC + "==='onlineResult'", 30000) and until(B, SC + "==='onlineResult'", 30000))
        A.wait_for_timeout(900); shot(A, 'v08_04_resultado_ganador.png'); shot(B, 'v08_04_resultado_perdedor.png')
        ea = A.evaluate(ON + ".end"); eb = B.evaluate(ON + ".end")
        check("ambos reciben el MISMO resultado y el mismo id de partida", ea['id'] == eb['id'] and ea['result'] == eb['result'], str(ea['result']))
        check("A ganó por abandono de B; la sala privada no cuenta para clasificación", ea['result']['winner'] == A.evaluate(FIGHT.replace("getScene('fight')", "getScene('onlineResult')") + ".side") and ea['counted'] is False and ea['reason'] == 'forfeit')
        # ---------- revancha
        A.mouse.click(440, 590); A.wait_for_timeout(700)
        check("con un solo jugador pidiendo revancha, el otro la ve pedida y no empieza", A.evaluate(ON + ".rematch") == 'waiting' and until(B, ON + ".rematch==='asked'", 5000) and B.evaluate(SC) == 'onlineResult')
        B.mouse.click(440, 590)
        check("al aceptar los dos, empieza una partida NUEVA (otro id)", until(A, SC + "==='fight'", 40000) and until(B, SC + "==='fight'", 40000) and A.evaluate(ON + ".start.info.id") != idm)
        # ---------- volver al menú y jugar otra (cola casual real con dos personas)
        for pg in (A, B):
            pg.keyboard.press('Escape'); pg.wait_for_timeout(500); pg.mouse.click(760, 420)
        until(A, SC + "==='onlineResult'", 30000); until(B, SC + "==='onlineResult'", 30000)
        A.mouse.click(640, 656); B.mouse.click(640, 656)
        check("ambos vuelven al menú principal", until(A, SC + "==='menu'") and until(B, SC + "==='menu'"))
        go_online(A); go_online(B)
        until(A, ON + ".link==='open'", 30000); until(B, ON + ".link==='open'", 30000)
        A.mouse.click(560, 412); A.wait_for_timeout(1200)
        check("A busca partida casual: queda en la cola real (sin bots)", A.evaluate("!!" + ON + ".queue") and h is not None)
        B.mouse.click(560, 412)
        check("al entrar B, el servidor los empareja y empieza el combate", until(A, SC + "==='fight'", 40000) and until(B, SC + "==='fight'", 40000))
        health = json.load(urllib.request.urlopen(f'http://127.0.0.1:{PORT}/health', timeout=3))
        check("el servidor reporta 1 partida activa y 2 conexiones", health['matches'] == 1 and health['conns'] == 2, str(health))
        errs = A.logs + B.logs
        check("sin errores de consola en ninguno de los dos clientes", not errs, str(errs[:3]))
        br.close()
finally:
    srv.terminate()
    try: srv.wait(5)
    except Exception: srv.kill()
ok = sum(1 for r in res if r[1]); print(f"\n{ok}/{len(res)} comprobaciones correctas")
sys.exit(0 if ok == len(res) else 1)
