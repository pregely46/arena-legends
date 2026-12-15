"""Prueba de navegador: progreso, persistencia, idioma, nombre, copia de seguridad, migración y recuperación.
Uso: python3 -I tests/browser/meta.py [ruta/index.html]   (sobre dist/ de producción, se usa ?debug=1 sólo para leer el estado)"""
import os, sys, json, tempfile
from playwright.sync_api import sync_playwright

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
SC = "(()=>{const s=window.__game.scene.getScenes(true);return s.length?s[0].scene.key:null})()"
FIGHT = "window.__game.scene.getScene('fight')"
ARGS = ["--use-angle=swiftshader","--enable-unsafe-swiftshader","--ignore-gpu-blocklist","--enable-webgl","--no-sandbox","--autoplay-policy=no-user-gesture-required"]
Q = "?profile=m&debug=1"
P = lambda pg: pg.evaluate("JSON.parse(JSON.stringify(window.__META.profile))")
G = lambda pg: pg.evaluate("JSON.parse(JSON.stringify(window.__META.progress))")
LANG = lambda pg: pg.evaluate("window.__META.I18N.getLang()")

def open_menu(pg, q=Q):
    pg.goto(URL + q); return until(pg, SC + "==='menu'", 40000)

def to_tab(pg, idx):
    """Pestañas de ajustes con el teclado (↑ a la fila de pestañas y → idx veces); deja el foco en la primera fila."""
    kb = pg.keyboard
    kb.press("ArrowUp")
    for _ in range(idx): kb.press("ArrowRight"); pg.wait_for_timeout(450)
    kb.press("ArrowDown")

with sync_playwright() as p:
    br = p.chromium.launch(executable_path="/usr/bin/google-chrome", args=ARGS)
    ctx = br.new_context(viewport={"width": 1280, "height": 720}, locale="es-AR", accept_downloads=True)
    pg = ctx.new_page(); logs = []
    pg.on("pageerror", lambda e: logs.append("PAGEERROR " + str(e)))
    pg.on("console", lambda m: logs.append(m.text) if m.type == "error" and "GPU stall" not in m.text else None)
    kb = pg.keyboard

    # ---------- perfil nuevo
    check("el menú carga con perfil nuevo", open_menu(pg))
    check("idioma detectado del navegador (es-AR → es)", LANG(pg) == 'es', LANG(pg))
    check("<html lang> acompaña al idioma", pg.evaluate("document.documentElement.lang") == 'es', pg.evaluate("document.documentElement.lang"))
    p0, g0 = P(pg), G(pg)
    check("perfil nuevo: 0 partidas, 0 puntos, 0 XP", p0['played'] == 0 and p0['points'] == 0 and g0['xp'] == 0)

    # ---------- una partida real (amistosa) → una sola recompensa
    pg.goto(URL + Q + "&scene=fight&p=warrior&r=mage&d=easy&arena=coliseum")
    check("la partida amistosa empieza", until(pg, FIGHT + ".match && " + FIGHT + ".match.state==='fighting'", 40000))
    pg.evaluate("(()=>{" + FIGHT + ".runner.ais[1]=null;const m=" + FIGHT + ".match,f=m.fighters;f[0].x=f[0].px=500;f[0].y=f[0].py=370;f[1].x=f[1].px=565;f[1].y=f[1].py=370;f[1].hp=20;f[0].locked=true;})()")
    kb.down("ArrowRight"); pg.wait_for_timeout(120); kb.up("ArrowRight")
    kb.down("KeyA"); until(pg, FIGHT + ".match.state==='ended'", 8000); kb.up("KeyA")
    check("aparecen los resultados", until(pg, SC + "==='results'", 15000))
    pg.wait_for_timeout(800)
    p1, g1 = P(pg), G(pg)
    check("se registró exactamente 1 partida y 1 victoria", p1['played'] == 1 and p1['wins'] == 1, f"{p1['played']}/{p1['wins']}")
    check("casual: otorga XP pero NO puntos de rango", g1['xp'] > 0 and p1['points'] == 0 and p1['rankedPlayed'] == 0, f"xp={g1['xp']} pts={p1['points']}")
    check("la maestría del guerrero subió", g1['mastery']['warrior']['xp'] > 0, str(g1['mastery']['warrior']))
    mid = p1['history'][0]['id']
    # reenviar la misma partida (error de UI / doble evento) no duplica nada
    dup = pg.evaluate("""(id)=>{const r=window.__META.recordMatch({id,mode:'casual',ranked:false,player:'warrior',rival:'mage',diff:'easy',arena:'coliseum',winner:0,time:60,dealt:900,taken:100,interrupts:0,ultInterrupts:0,dodges:0,bigDodges:0,projFired:0,projHit:0,meleeThrown:0,meleeHit:0,hpFrac:0.9});return r.duplicate}""", mid)
    p2, g2 = P(pg), G(pg)
    check("registrar dos veces la misma partida no duplica", dup is True and p2['played'] == 1 and g2['xp'] == g1['xp'], f"dup={dup} played={p2['played']} xp {g1['xp']}->{g2['xp']}")

    # ---------- recarga: persistencia
    open_menu(pg); pg.wait_for_timeout(500)
    p3, g3 = P(pg), G(pg)
    check("tras cerrar y reabrir el progreso sigue ahí", p3['played'] == 1 and g3['xp'] == g1['xp'] and g3['mastery']['warrior']['xp'] == g1['mastery']['warrior']['xp'])
    # recargar en plena partida amistosa no registra nada
    pg.goto(URL + Q + "&scene=fight&p=warrior&r=mage&d=easy"); until(pg, FIGHT + ".match && " + FIGHT + ".match.state==='fighting'", 40000); pg.wait_for_timeout(500)
    open_menu(pg); pg.wait_for_timeout(300)
    check("recargar en plena partida amistosa no registra ni da XP", P(pg)['played'] == 1 and G(pg)['xp'] == g1['xp'])
    # entrenamiento: sin recompensas
    pg.goto(URL + Q + "&scene=fight&mode=training&p=warrior&r=dummy"); until(pg, FIGHT + ".match && " + FIGHT + ".match.state==='fighting'", 40000)
    pg.evaluate("(()=>{" + FIGHT + ".match.fighters[1].hp=1;})()"); pg.wait_for_timeout(300)
    open_menu(pg); pg.wait_for_timeout(300)
    check("entrenamiento: sin partidas, XP ni puntos", P(pg)['played'] == 1 and G(pg)['xp'] == g1['xp'] and P(pg)['points'] == 0)

    # ---------- idioma desde Ajustes (instantáneo y persistente)
    pg.goto(URL + Q + "&scene=settings"); until(pg, SC + "==='settings'", 40000); pg.wait_for_timeout(500)
    es_title = pg.evaluate("window.__game.scene.getScene('settings').children.list.filter(o=>o.type==='Text').map(o=>o.text).join('|')")
    kb.press("ArrowRight"); pg.wait_for_timeout(800)   # fila de idioma: siguiente idioma
    lang1 = LANG(pg)
    en_txt = pg.evaluate("window.__game.scene.getScene('settings').children.list.filter(o=>o.type==='Text').map(o=>o.text).join('|')")
    check("cambiar el idioma actualiza la pantalla al instante", lang1 != 'es' and en_txt != es_title, f"{lang1}: {en_txt[:60]}")
    check("el progreso no se toca al cambiar de idioma", P(pg)['played'] == 1 and G(pg)['xp'] == g1['xp'])
    check("el idioma elegido se guarda", pg.evaluate("JSON.parse(localStorage.getItem('arenaLegends.test.m.settings.v1')).lang") == lang1)
    open_menu(pg); pg.wait_for_timeout(300)
    check("tras recargar se mantiene el idioma elegido (aunque el navegador diga es-AR)", LANG(pg) == lang1, LANG(pg))
    for l in ['en', 'pt', 'fr', 'it', 'de', 'es']:   # recorre los seis idiomas y comprueba que no haya texto sin traducir en el menú
        pg.evaluate("(l)=>{window.__META.settings.lang=l;window.__META.I18N.setLang(l);window.__META.saveSettings();window.__game.scene.getScenes(true).forEach(s=>s.scene.restart())}", l)
        pg.wait_for_timeout(500)
        txt = pg.evaluate("window.__game.scene.getScenes(true)[0].children.list.filter(o=>o.type==='Text'&&o.visible).map(o=>o.text)")
        bad = [x for x in txt if x.startswith('menu.') or x.startswith('sel.') or x.startswith('set.') or x.startswith('undefined')]
        check(f"menú en '{l}': sin claves crudas ni 'undefined'", not bad and len(txt) > 8, str(bad[:3]))
    # ---------- nombre del jugador (prompt del navegador)
    pg.once("dialog", lambda d: d.accept("  <b>Aldana</b>  " + "x" * 40))
    pg.goto(URL + Q + "&scene=settings"); until(pg, SC + "==='settings'", 40000); pg.wait_for_timeout(500)
    kb.press("ArrowDown"); kb.press("Enter"); pg.wait_for_timeout(800)
    nm = G(pg)['name']
    check("el nombre se guarda saneado (sin etiquetas, con tope de largo)", 'Aldana' in nm and '<' not in nm and '>' not in nm and 0 < len(nm) <= 16, repr(nm))
    open_menu(pg); pg.wait_for_timeout(300)
    check("el nombre persiste tras recargar", G(pg)['name'] == nm)

    # ---------- copia de seguridad: exportar, borrar con confirmación, importar
    pg.goto(URL + Q + "&scene=settings"); until(pg, SC + "==='settings'", 40000); pg.wait_for_timeout(500)
    to_tab(pg, 5); pg.wait_for_timeout(300)
    with pg.expect_download(timeout=10000) as dl:
        kb.press("Enter")
    d = dl.value; tmp = os.path.join(tempfile.mkdtemp(), 'copia.json'); d.save_as(tmp)
    body = open(tmp, encoding='utf-8').read()
    check("exportar descarga un archivo JSON con perfil y progreso", '"profile"' in body and '"progress"' in body, d.suggested_filename)
    check("la copia no contiene claves ni datos del sistema", 'token' not in body.lower() and 'password' not in body.lower())
    # borrar: pide confirmación; cancelar no borra
    kb.press("ArrowDown"); kb.press("ArrowDown"); kb.press("Enter"); pg.wait_for_timeout(500)
    kb.press("Escape"); pg.wait_for_timeout(400)
    check("borrar progreso: cancelar (ESC) no borra nada", P(pg)['played'] == 1 and G(pg)['xp'] == g1['xp'])
    kb.press("Enter"); pg.wait_for_timeout(500); kb.press("ArrowLeft"); kb.press("Enter"); pg.wait_for_timeout(1000)   # el foco empieza en CANCELAR; ← = CONFIRMAR
    check("borrar progreso: confirmado deja el perfil en cero", P(pg)['played'] == 0 and G(pg)['xp'] == 0, f"{P(pg)['played']}/{G(pg)['xp']}")
    # importar una copia válida
    pg.wait_for_timeout(500)       # tras borrar, la pantalla se recarga ya en la pestaña DATOS
    kb.press("ArrowDown")
    with pg.expect_file_chooser(timeout=8000) as fc:
        pg.wait_for_timeout(400)      # deja que Playwright active la interceptación del selector antes de pulsar
        kb.press("Enter")
    fc.value.set_files(tmp); pg.wait_for_timeout(800)
    kb.press("ArrowLeft"); kb.press("Enter"); pg.wait_for_timeout(1000)
    check("importar la copia restaura partidas, XP y nombre", P(pg)['played'] == 1 and G(pg)['xp'] == g1['xp'] and G(pg)['name'] == nm, f"{P(pg)['played']}/{G(pg)['xp']}/{G(pg)['name']}")
    # importar un archivo inválido se rechaza sin tocar nada
    bad = os.path.join(os.path.dirname(tmp), 'malo.json'); open(bad, 'w').write('{"hola": [1,2,3]')
    pg.wait_for_timeout(500); kb.press("ArrowDown")
    with pg.expect_file_chooser(timeout=8000) as fc:
        pg.wait_for_timeout(400)      # deja que Playwright active la interceptación del selector antes de pulsar
        kb.press("Enter")
    fc.value.set_files(bad); pg.wait_for_timeout(800)
    check("importar un archivo inválido se rechaza y no cambia el progreso", P(pg)['played'] == 1 and G(pg)['xp'] == g1['xp'])

    # ---------- migración desde v0.5 (perfil v2) y recuperación ante datos dañados
    pg.goto(URL + "?profile=mig&debug=1"); until(pg, SC + "==='menu'", 40000)
    pg.evaluate("localStorage.setItem('arenaLegends.test.mig.profile.v2', JSON.stringify({v:2,rating:1150,played:5,wins:3,losses:2,draws:0,rankedPlayed:3,rankedWins:2,rankedLosses:1,rankedDraws:0,streak:1,bestStreak:2,history:[],byClass:{},recent:[]}))")
    pg.goto(URL + "?profile=mig&debug=1"); until(pg, SC + "==='menu'", 40000); pg.wait_for_timeout(500)
    pm = pg.evaluate("JSON.parse(JSON.stringify(window.__META.profile))")
    check("migración v0.5 → v0.6 conserva partidas, victorias y racha", pm['v'] == 3 and pm['played'] == 5 and pm['wins'] == 3 and pm['bestStreak'] >= 2, f"{pm['played']}/{pm['wins']}")
    check("la migración no borra la clave vieja", pg.evaluate("localStorage.getItem('arenaLegends.test.mig.profile.v2')") is not None)
    pg.evaluate("localStorage.setItem('arenaLegends.test.mig.profile.v3','{{{roto'); localStorage.setItem('arenaLegends.test.mig.progress.v1','[[[')")
    pg.goto(URL + "?profile=mig&debug=1"); ok = until(pg, SC + "==='menu'", 40000)
    check("datos dañados: el juego arranca igual (no se queda cargando)", ok)
    errs = [l for l in logs if 'accounts.google' not in l]
    check("sin errores de consola", not errs, '; '.join(errs[:3]))
    keys = pg.evaluate("Object.keys(localStorage)")
    check("sólo se usó almacenamiento de prueba (el perfil real no se tocó)", not any(k.startswith('arenaLegends.') and not k.startswith('arenaLegends.test.') for k in keys), str(keys))
    br.close()
bad = [r for r in res if not r[1]]
print(f"\n{len(res)-len(bad)}/{len(res)} comprobaciones correctas")
sys.exit(1 if bad else 0)
