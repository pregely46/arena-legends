"""Prueba de navegador de CUENTAS ONLINE (v0.8): dos jugadores con cuenta (registro por la interfaz real), perfil, regalo de bienvenida,
tienda, clasificatoria con Elo, ranking, historial y amistad, contra el servidor REAL con SupabaseBackend + PostgreSQL local
(migraciones reales) detrás de un simulador del protocolo de Supabase. NO es Supabase real ni dos celulares.
Uso: npm run build && python3 -I tests/browser/accounts.py   (necesita PostgreSQL local y root; ver tests/db/)"""
import os, sys, subprocess, time, json, re, threading, http.server, socketserver, urllib.request
from playwright.sync_api import sync_playwright

ROOT = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..'))
res = []
SHOTS = os.environ.get('SHOTS')
def shot(pg, name):
    # capturas reales opcionales: SHOTS=carpeta python3 -I tests/browser/accounts.py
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
ON = "window.__ONLINE"

def go_online(pg):
    """v0.10: el menú es un lobby: selector de modo (caja inferior derecha) → «Online» → JUGAR."""
    pg.mouse.click(1000, 548); pg.wait_for_timeout(400); pg.mouse.click(640, 478); pg.wait_for_timeout(400); pg.mouse.click(1000, 634)
FIGHT = "window.__game.scene.getScene('fight')"

# servir dist por HTTP (localhost): así localStorage y fetch se comportan como en producción
class Q(http.server.SimpleHTTPRequestHandler):
    def __init__(s, *a, **k): super().__init__(*a, directory=os.path.join(ROOT, 'dist'), **k)
    def log_message(s, *a): pass
socketserver.TCPServer.allow_reuse_address = True
web = socketserver.TCPServer(('127.0.0.1', 0), Q); WP = web.server_address[1]
threading.Thread(target=web.serve_forever, daemon=True).start()

dev = subprocess.Popen(['npx', 'tsx', 'tests/db/dev.ts', '8793', '8794'], cwd=ROOT, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True, start_new_session=True)
try:
    info = json.loads(dev.stdout.readline())
    CTL = f"http://127.0.0.1:{info['ctl']}"
    def ctl(path): return json.load(urllib.request.urlopen(CTL + path, timeout=10))
    def sql(q): return ctl('/sql/' + urllib.request.quote(q)).get('r')
    URL = lambda profile: f"http://127.0.0.1:{WP}/index.html?profile={profile}&debug=1&server={info['server']}&supabase={info['shim']}&pubkey={info['pub']}"

    with sync_playwright() as p:
        br = p.chromium.launch(executable_path="/usr/bin/google-chrome", args=ARGS)
        def newpage(profile):
            ctx = br.new_context(viewport={"width": 1280, "height": 720}, locale="es-AR")
            pg = ctx.new_page(); logs = []
            pg.on("pageerror", lambda e: logs.append("PAGEERROR " + str(e)))
            pg.on("console", lambda m: logs.append(m.text) if m.type == "error" and not any(x in m.text for x in ("GPU stall", "GL Driver", "WebSocket", "Failed to load resource")) else None)
            pg.goto(URL(profile)); pg.logs = logs
            until(pg, SC + "==='menu'", 40000)
            return pg
        A = newpage('acA'); B = newpage('acB')
        check("dos clientes abren el menú", A.evaluate(SC) == 'menu' and B.evaluate(SC) == 'menu')

        def to_online(pg):
            go_online(pg); until(pg, SC + "==='online'")
        def register(pg, email, pw):
            until(pg, SC + "==='account'")
            pg.mouse.click(640, 418)                                   # CREAR CUENTA
            pg.wait_for_selector('.al-dlg input#al-email', timeout=5000)
            pg.fill('#al-email', email); pg.fill('#al-pass', pw); pg.fill('#al-pass2', pw)
            pg.click('.al-dlg button.ok')
        for pg in (A, B): to_online(pg)
        check("sin cuenta: la clasificatoria dice que necesita iniciar sesión (no figura activa)", A.evaluate("window.__game.scene.getScene('online').btns.ranked.alpha<1"))
        until(A, ON + ".link==='open'", 30000)
        A.mouse.click(560, 470)
        check("pulsar clasificatoria sin cuenta lleva a la pantalla de cuenta", until(A, SC + "==='account'"))
        A.wait_for_timeout(600); shot(A, 'v08_00_iniciar_sesion.png')
        check("se ofrece iniciar sesión o crear cuenta (invitado sigue pudiendo jugar privadas/casuales)", A.evaluate("document.querySelector('.al-dlg')") is None)

        # ---------- registro real por la interfaz
        register(A, 'ana@example.test', 'clave-segura-1')
        check("A: la cuenta queda creada y con sesión iniciada", until(A, ON + ".isAccount", 30000), A.evaluate(ON + ".me && " + ON + ".me.name") or '')
        check("A: la sesión (tokens) quedó guardada y NO la contraseña", A.evaluate("(()=>{const r=localStorage.getItem('arenaLegends.auth')||'';return r.includes('tok-')&&!r.includes('clave-segura')})()"))
        until(A, ON + ".account!==null", 20000)
        check("A: perfil y billetera sincronizados desde el servidor", A.evaluate(ON + ".account.wallet.coins") == 0 and A.evaluate(ON + ".account.profile.display_name").startswith('Luchador'))
        # perfil
        A.mouse.click(960, 220); A.wait_for_selector('.al-dlg input#al-name', timeout=5000)
        A.fill('#al-name', 'Admin'); A.click('.al-dlg button.ok'); A.wait_for_timeout(800)
        msg = A.inner_text('.al-dlg .msg')
        check("perfil: un nombre reservado se rechaza con mensaje claro", 'reservado' in msg.lower(), msg)
        A.fill('#al-name', 'Ana Test'); A.fill('#al-country', 'ar'); A.click('.al-dlg button.ok')
        check("perfil: nombre y país guardados", until(A, ON + ".account && " + ON + ".account.profile.display_name==='Ana Test' && " + ON + ".account.profile.country==='AR'", 15000))
        A.mouse.click(960, 280)
        check("regalo de bienvenida: +300 monedas una sola vez", until(A, ON + ".account.wallet.coins===300 && " + ON + ".account.wallet.welcome_claimed", 15000))
        shot(A, 'v08_05_cuenta_perfil.png')
        check("regalo ya reclamado: el botón desaparece", A.evaluate("window.__game.scene.getScene('account').content.filter(o=>o.type==='Container' && o.label && /REGALO/.test(o.label.text)).length") == 0)

        # ---------- tienda online: compra desde la interfaz
        A.mouse.click(1040, 124); A.wait_for_timeout(600)
        rows = A.evaluate("window.__game.scene.getScene('account').content.filter(o=>o.type==='Text' && /^🪙 \\d+$/.test(o.text)).map(o=>[o.text,o.y])")
        cheap = [r for r in rows if int(r[0].split(' ')[1]) <= 300]
        check("tienda online: se listan objetos a la venta con precio del catálogo", len(rows) > 0, str(rows[:4]))
        shot(A, 'v08_06_tienda_online.png')
        if not cheap:
            A.mouse.click(270 + 3 * 190, 170); A.wait_for_timeout(600)       # categoría Perfil (avatares, marcos, títulos: más baratos)
            rows = A.evaluate("window.__game.scene.getScene('account').content.filter(o=>o.type==='Text' && /^🪙 \\d+$/.test(o.text)).map(o=>[o.text,o.y])")
            cheap = [r for r in rows if int(r[0].split(' ')[1]) <= 300]
        if cheap:
            price = int(cheap[0][0].split(' ')[1]); y = cheap[0][1]
            A.mouse.click(960, y)
            check("compra: se descuenta el precio del catálogo y el objeto queda en el inventario", until(A, ON + f".account.wallet.coins==={300 - price} && " + ON + ".account.inventory.length===1", 15000), f"precio {price}")
            check("la base tiene la compra y el movimiento", sql("select count(*) from public.player_inventory") == '1' and sql("select count(*) from public.wallet_transactions where reason like 'purchase:%'") == '1')
        else:
            check("compra: se encontró un objeto asequible", False, str(rows))

        # ---------- segunda cuenta
        B.mouse.click(560, 470); until(B, SC + "==='account'")
        register(B, 'beto@example.test', 'otra-clave-22')
        until(B, ON + ".account!==null", 30000)
        B.mouse.click(960, 220); B.wait_for_selector('.al-dlg input#al-name', timeout=5000)
        B.fill('#al-name', 'Beto Sombra'); B.fill('#al-country', 'AR'); B.click('.al-dlg button.ok')
        check("B: perfil propio", until(B, ON + ".account.profile.display_name==='Beto Sombra'", 15000))

        # ---------- clasificatoria: ambas cuentas buscan rival
        for pg in (A, B):
            pg.mouse.click(640, 682); until(pg, SC + "==='online'")        # VOLVER
            until(pg, ON + ".link==='open'", 20000)
        check("con cuenta, la clasificatoria queda disponible", A.evaluate(ON + ".rankedAvailable") is True and B.evaluate(ON + ".rankedAvailable") is True)
        A.mouse.click(560, 470); B.mouse.click(560, 470)
        check("ambas cuentas se emparejan en clasificatoria y empieza el combate", until(A, SC + "==='fight'", 40000) and until(B, SC + "==='fight'", 40000))
        check("la sala es de tipo ranked", A.evaluate(ON + ".start.info.kind") == 'ranked')
        until(A, FIGHT + ".match.state==='fighting'", 20000); A.wait_for_timeout(600)
        sideA = A.evaluate(FIGHT + ".orun.side")
        ctl(f"/ko/{1 - sideA}")                                            # el servidor elimina al rival de A (A gana)
        check("ambos reciben el resultado del servidor", until(A, SC + "==='onlineResult'", 25000) and until(B, SC + "==='onlineResult'", 25000))
        check("resultado guardado: A +20 y B -20 (Elo), confirmado por la base", until(A, ON + ".end && " + ON + ".end.reward && " + ON + ".end.reward.saved===true", 15000) and A.evaluate(ON + ".end.reward.points") == 20 and B.evaluate(ON + ".end.reward.points") == -20, f"A={A.evaluate(ON + '.end.reward')} B={B.evaluate(ON + '.end.reward')}")
        check("la base guardó la partida, los participantes y los puntos", sql("select count(*) from public.matches where mode='ranked'") == '1' and sql("select string_agg(rating_after::text, ',' order by rating_after) from public.match_participants") == '980,1020')
        txt = A.evaluate("window.__game.scene.getScene('onlineResult').children.list.filter(o=>o.type==='Text').map(o=>o.text).join(' | ')")
        check("la pantalla de resultado muestra los puntos de rango ganados", '+20' in txt or '20' in txt, txt[:200])
        check("clasificatoria: no hay revancha directa (vuelve al emparejamiento)", 'REVANCHA' not in txt.upper() or A.evaluate("window.__game.scene.getScene('onlineResult').children.list.filter(o=>o.type==='Container' && o.label && /REVANCHA/.test(o.label.text) && o.visible).length") == 0)

        # ---------- ranking, historial, amistad desde la interfaz
        A.mouse.click(640, 656); until(A, SC + "==='menu'"); go_online(A); until(A, SC + "==='online'"); until(A, ON + ".link==='open'", 20000)
        A.mouse.click(560, 528); until(A, SC + "==='account'"); until(A, ON + ".account!==null", 20000); until(A, "window.__game.scene.getScene('account').content.length>3", 15000); A.wait_for_timeout(500)
        A.mouse.click(640 - 200, 124); A.wait_for_timeout(1200)
        rk = A.evaluate("window.__game.scene.getScene('account').content.filter(o=>o.type==='Text').map(o=>o.text).join(' | ')")
        check("ranking mundial: aparecen los dos jugadores reales, Ana primera con 1020", 'Ana Test' in rk and 'Beto Sombra' in rk and '1020' in rk and rk.index('Ana Test') < rk.index('Beto Sombra'), rk[:200])
        shot(A, 'v08_07_ranking.png')
        A.mouse.click(640 + 200, 124); A.wait_for_timeout(1000)
        hs = A.evaluate("window.__game.scene.getScene('account').content.filter(o=>o.type==='Text').map(o=>o.text).join(' | ')")
        check("historial: la victoria clasificatoria contra Beto Sombra", 'Beto Sombra' in hs and 'VICTORIA' in hs, hs[:200])
        shot(A, 'v08_08_historial.png')
        A.mouse.click(640, 124); A.wait_for_timeout(500)                    # AMIGOS
        A.mouse.click(900, 170); A.wait_for_selector('.al-dlg input#al-q', timeout=5000)
        A.fill('#al-q', 'Beto'); A.click('.al-dlg button.ok'); A.wait_for_selector('.al-dlg .box button:has-text("Beto Sombra")', timeout=8000)
        A.click('.al-dlg .box button:has-text("Beto Sombra")'); A.wait_for_timeout(800)
        check("amistad: solicitud enviada desde la búsqueda", 'enviada' in A.inner_text('.al-dlg .msg').lower(), A.inner_text('.al-dlg .msg'))
        A.click('.al-dlg button.no')
        B.mouse.click(640, 656); until(B, SC + "==='menu'"); go_online(B); until(B, SC + "==='online'"); until(B, ON + ".link==='open'", 20000)
        B.mouse.click(560, 528); until(B, SC + "==='account'"); until(B, ON + ".account!==null", 20000); until(B, "window.__game.scene.getScene('account').content.length>3", 15000); B.wait_for_timeout(500)
        B.mouse.click(640, 124); B.wait_for_timeout(1500)
        fr = B.evaluate("window.__game.scene.getScene('account').content.filter(o=>o.type==='Text').map(o=>o.text).join(' | ')")
        check("amistad: B ve la solicitud entrante de Ana", 'Ana Test' in fr and 'solicitud' in fr.lower(), fr[:200])
        B.mouse.click(840, 216); B.wait_for_timeout(1200)
        fr = B.evaluate("window.__game.scene.getScene('account').content.filter(o=>o.type==='Text').map(o=>o.text).join(' | ')")
        check("amistad aceptada: aparece con su estado de presencia real", 'Ana Test' in fr and ('en línea' in fr or 'en una sala' in fr), fr[:200])
        shot(B, 'v08_09_amigos.png')

        # ---------- sesión: cerrar y volver a entrar; base caída
        A.mouse.click(640 - 400, 124); A.wait_for_timeout(500)              # PERFIL
        A.mouse.click(960, 340); until(A, SC + "==='online'", 15000)
        check("cerrar sesión: se borran los tokens y se vuelve a modo invitado", A.evaluate("localStorage.getItem('arenaLegends.auth')") is None and A.evaluate(ON + ".signedIn") is False)
        check("la sesión de B sigue intacta (otra cuenta)", B.evaluate(ON + ".isAccount") is True)
        ctl('/down/on')
        A.reload(); until(A, SC + "==='menu'", 40000)
        B.mouse.click(640, 682); until(B, SC + "==='online'")
        B.evaluate(ON + ".disconnect()"); B.reload(); until(B, SC + "==='menu'", 40000); go_online(B); until(B, SC + "==='online'")
        until(B, ON + ".link!=='waking' && " + ON + ".link!=='connecting'", 30000)
        st = B.evaluate("[" + ON + ".link, " + ON + ".error]")
        check("base de datos caída: con sesión guardada NO se entra como invitado en silencio", st[0] != 'open' or B.evaluate(ON + ".isAccount") is True, str(st))
        ctl('/down/off')
        errs = [l for pg in (A, B) for l in pg.logs]
        check("sin errores de consola en los dos clientes", not errs, str(errs[:3]))
        br.close()
finally:
    import signal
    try: os.killpg(dev.pid, signal.SIGTERM)         # npx → tsx → node: se cierra todo el grupo (y con él PostgreSQL de prueba)
    except Exception: pass
    try: dev.wait(timeout=15)
    except Exception: pass
    web.shutdown()
ok = sum(1 for r in res if r[1]); print(f"---- {ok}/{len(res)} comprobaciones correctas")
sys.exit(0 if ok == len(res) else 1)
