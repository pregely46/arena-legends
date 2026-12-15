"""Prueba de navegador: partida completa sólo con teclado, del menú a la revancha.
Uso: python3 -I tests/browser/keyboard.py [ruta/index.html]
El ratón sólo se mueve para comprobar que NO influye. Nunca se hace clic."""
import os, sys, json
from playwright.sync_api import sync_playwright

PATH = sys.argv[1] if len(sys.argv) > 1 else os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'dist', 'index.html')
res = []
def check(name, ok, info=''):
    res.append((name, bool(ok), info)); print(('OK   ' if ok else 'FALLA'), name, info)

def until(pg, js, timeout=30000, step=100):
    waited = 0
    while waited < timeout:
        if pg.evaluate(js): return True
        pg.wait_for_timeout(step); waited += step
    return False

SC = "(()=>{const s=window.__game.scene.getScenes(true);return s.length?s[0].scene.key:null})()"
FIGHT = "window.__game.scene.getScene('fight')"
ARGS = ["--use-angle=swiftshader","--enable-unsafe-swiftshader","--ignore-gpu-blocklist","--enable-webgl","--no-sandbox","--autoplay-policy=no-user-gesture-required"]

with sync_playwright() as p:
    b = p.chromium.launch(executable_path="/usr/bin/google-chrome", args=ARGS)
    pg = b.new_context(viewport={"width":1280,"height":720}, locale="es-AR").new_page()
    logs = []
    pg.on("console", lambda m: logs.append(m.type+": "+m.text) if m.type in ("error",) and "GPU stall" not in m.text else None)
    pg.on("pageerror", lambda e: logs.append("PAGEERROR: "+str(e)))
    pg.goto("file://"+PATH+"?profile=t")
    check("menú principal carga", until(pg, SC+"==='menu'", 40000))
    pg.wait_for_timeout(400)
    kb = pg.keyboard
    # --- navegación del menú
    kb.press("ArrowDown"); kb.press("ArrowDown"); kb.press("ArrowUp"); kb.press("ArrowUp")
    kb.press("Enter")
    check("ENTER en JUGAR abre la selección", until(pg, SC+"==='select'"))
    pg.wait_for_timeout(400)
    kb.press("Escape")
    check("ESC vuelve al menú", until(pg, SC+"==='menu'"))
    pg.wait_for_timeout(300)
    # ajustes: entrar, bajar, cambiar valor, salir
    for _ in range(5): kb.press("ArrowDown")
    kb.press("ArrowRight")            # cuadrícula 2×3: la última celda es CONFIGURACIÓN
    kb.press("Enter")
    check("CONFIGURACIÓN navegable", until(pg, SC+"==='settings'"))
    pg.wait_for_timeout(400)
    v0 = pg.evaluate("JSON.parse(localStorage.getItem('arenaLegends.test.t.settings.v1')||'{}').music")
    kb.press("ArrowUp"); kb.press("ArrowRight"); pg.wait_for_timeout(500)   # fila de pestañas → AUDIO (sólo teclado)
    cat = pg.evaluate("window.__game.scene.getScene('settings').cat")
    check("las pestañas de ajustes se cambian con el teclado", cat == 'audio', str(cat))
    kb.press("ArrowDown"); kb.press("ArrowDown"); kb.press("ArrowRight"); kb.press("ArrowRight")   # música
    pg.wait_for_timeout(200)
    v1 = pg.evaluate("JSON.parse(localStorage.getItem('arenaLegends.test.t.settings.v1')||'{}').music")
    check("slider de música cambia con ← →", v1 is not None and (v0 is None or v1 > v0), f"{v0}->{v1}")
    kb.press("Escape")
    check("ESC sale de ajustes", until(pg, SC+"==='menu'"))
    pg.wait_for_timeout(300)
    # --- selección y combate
    kb.press("Enter"); until(pg, SC+"==='select'"); pg.wait_for_timeout(400)
    kb.press("ArrowRight"); pg.wait_for_timeout(100); kb.press("ArrowLeft")   # cambia de luchador y vuelve
    cls = pg.evaluate("window.__game.scene.getScene('select').pick.join(',')")
    check("selector de luchador responde a ← →", cls == 'warrior,mage', cls)
    kb.press("Enter")
    check("ENTER inicia el combate", until(pg, SC+"==='fight'"))
    check("cuenta regresiva termina", until(pg, FIGHT+".match.state==='fighting'", 20000))
    # --- control sólo por teclado, ratón ignorado
    st = pg.evaluate("(()=>{const f="+FIGHT+".match.fighters[0];return {x:f.x,y:f.y,h:f.heading,locked:f.locked}})()")
    pg.mouse.move(100, 100); pg.wait_for_timeout(150); pg.mouse.move(1200, 650); pg.wait_for_timeout(150); pg.mouse.move(640, 20)
    pg.wait_for_timeout(300)
    st2 = pg.evaluate("(()=>{const f="+FIGHT+".match.fighters[0];return {x:f.x,y:f.y,h:f.heading}})()")
    check("mover el ratón no mueve ni gira al personaje", abs(st2['x']-st['x'])<0.01 and abs(st2['y']-st['y'])<0.01 and abs(st2['h']-st['h'])<1e-6, f"{st['h']:.3f}->{st2['h']:.3f}")
    kb.down("ArrowUp"); pg.wait_for_timeout(500); pg.mouse.move(900, 500); pg.wait_for_timeout(300); kb.up("ArrowUp")
    st3 = pg.evaluate("(()=>{const f="+FIGHT+".match.fighters[0];return {x:f.x,y:f.y,h:f.heading}})()")
    import math
    check("↑ mueve hacia arriba y orienta arriba (con ratón en otro lado)", st3['y'] < st2['y']-20 and abs(st3['h'] - (-math.pi/2)) < 0.05, f"y {st2['y']:.0f}->{st3['y']:.0f} h={st3['h']:.2f}")
    kb.down("ArrowRight"); kb.down("ArrowDown"); pg.wait_for_timeout(400)
    st4 = pg.evaluate("(()=>{const f="+FIGHT+".match.fighters[0];return {h:f.heading}})()")
    kb.up("ArrowRight"); kb.up("ArrowDown")
    check("diagonal ↘ orienta a 45°", abs(st4['h'] - math.pi/4) < 0.05, f"{st4['h']:.2f}")
    # acercar y atacar con A (sin ratón)
    pg.evaluate("(()=>{const m="+FIGHT+".match,f=m.fighters;f[0].x=f[0].px=500;f[0].y=f[0].py=370;f[1].x=f[1].px=570;f[1].y=f[1].py=370;"+FIGHT+".runner.ais[1]=null;})()")
    kb.down("KeyA"); pg.wait_for_timeout(1500); kb.up("KeyA")
    thrown = pg.evaluate(FIGHT+".match.fighters[0].stats.meleeThrown")
    check("mantener A repite el ataque básico", thrown >= 2, f"golpes={thrown}")
    # habilidades por teclado
    pg.evaluate("(()=>{const f="+FIGHT+".match.fighters;f[0].cd.a1=0;f[0].cd.a2=0;f[0].cd.a3=0;f[0].cd.a4=0;f[0].cd.ult=0;f[0].cd.dodge=0;})()")
    used0 = pg.evaluate(FIGHT+".match.fighters[0].stats.casts")
    for k in ["KeyS","KeyF","KeyQ"]:
        kb.press(k); pg.wait_for_timeout(700)
    used1 = pg.evaluate(FIGHT+".match.fighters[0].stats.casts")
    check("S, F y Q lanzan habilidades", used1 - used0 >= 2, f"{used0}->{used1}")
    kb.down("ArrowLeft"); kb.press("Space"); pg.wait_for_timeout(500); kb.up("ArrowLeft")
    check("ESPACIO esquiva", pg.evaluate(FIGHT+".match.fighters[0].cd.dodge") > 0)
    lock0 = pg.evaluate(FIGHT+".match.fighters[0].locked")
    kb.press("Tab"); pg.wait_for_timeout(200)
    lock1 = pg.evaluate(FIGHT+".match.fighters[0].locked")
    kb.press("Tab"); pg.wait_for_timeout(200)
    lock2 = pg.evaluate(FIGHT+".match.fighters[0].locked")
    check("TAB fija y libera el objetivo", lock0 != lock1 and lock2 == lock0, f"{lock0},{lock1},{lock2}")
    # pausa por teclado
    kb.press("Escape"); pg.wait_for_timeout(300)
    check("ESC pausa", pg.evaluate(FIGHT+".paused") is True)
    t_a = pg.evaluate(FIGHT+".match.time"); pg.wait_for_timeout(500); t_b = pg.evaluate(FIGHT+".match.time")
    check("la simulación queda detenida en pausa", abs(t_b - t_a) < 1e-6)
    kb.press("ArrowDown"); kb.press("ArrowUp")
    kb.press("Escape"); pg.wait_for_timeout(300)
    check("ESC reanuda", pg.evaluate(FIGHT+".paused") is False)
    # cambiar de ventana (perder el foco) pausa
    pg.evaluate("window.dispatchEvent(new Event('blur')); window.__game.events.emit('blur')")
    pg.wait_for_timeout(300)
    check("perder el foco pausa la partida", pg.evaluate(FIGHT+".paused") is True)
    kb.press("Escape"); pg.wait_for_timeout(300)
    check("se reanuda tras volver", pg.evaluate(FIGHT+".paused") is False)
    # terminar el combate: dejar al mago casi sin vida y rematar con A
    pg.evaluate("(()=>{const m="+FIGHT+".match,f=m.fighters;f[0].x=f[0].px=500;f[0].y=f[0].py=370;f[1].x=f[1].px=565;f[1].y=f[1].py=370;f[1].hp=20;f[0].locked=true;})()")
    kb.down("ArrowRight"); pg.wait_for_timeout(120); kb.up("ArrowRight")
    kb.down("KeyA"); ended = until(pg, FIGHT+".match.state==='ended'", 8000); kb.up("KeyA")
    check("se puede ganar sólo con teclado", ended)
    check("aparecen los resultados", until(pg, SC+"==='results'", 15000))
    pg.wait_for_timeout(500)
    focus = pg.evaluate("window.__game.scene.getScene('results').children.list.filter(o=>o.type==='Container'&&o.list&&o.list[1]&&o.list[1].text==='REVANCHA').length")
    check("pantalla de resultados con REVANCHA", focus == 1)
    prof = pg.evaluate("JSON.parse(localStorage.getItem('arenaLegends.test.t.profile.v3')||'null')")
    check("la partida quedó registrada una vez", prof and prof['played']==1 and prof['wins']==1 and prof['rankedPlayed']==0, json.dumps({k:prof[k] for k in ('played','wins','rankedPlayed')}) if prof else 'sin perfil')
    kb.press("Enter")
    check("ENTER = REVANCHA", until(pg, SC+"==='fight'", 8000))
    check("la revancha arranca", until(pg, FIGHT+".match.state==='fighting'", 20000))
    # salir al menú por la pausa
    kb.press("Escape"); pg.wait_for_timeout(300)
    kb.press("ArrowDown"); kb.press("ArrowDown"); kb.press("Enter")
    check("pausa → SALIR AL MENÚ", until(pg, SC+"==='menu'", 8000))
    prof2 = pg.evaluate("JSON.parse(localStorage.getItem('arenaLegends.test.t.profile.v3')||'null')")
    check("abandonar no registra partida", prof2 and prof2['played']==1)
    errs = [l for l in logs if 'accounts.google' not in l]
    check("sin errores de consola", not errs, '; '.join(errs[:3]))
    b.close()

bad = [r for r in res if not r[1]]
print(f"\n{len(res)-len(bad)}/{len(res)} comprobaciones correctas")
sys.exit(1 if bad else 0)
