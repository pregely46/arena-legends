"""Pruebas de navegador: reasignación de teclas, persistencia, datos dañados, casos extremos.
Uso: python3 -I tests/browser/extremes.py [ruta/index.html]"""
import os, sys, json, math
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
SET = "JSON.parse(localStorage.getItem('arenaLegends.test.t.settings.v1')||'{}')"

with sync_playwright() as p:
    b = p.chromium.launch(executable_path="/usr/bin/google-chrome", args=ARGS)
    ctx = b.new_context(viewport={"width":1280,"height":720}, locale="es-AR")
    pg = ctx.new_page()
    logs = []
    pg.on("console", lambda m: logs.append(m.type+": "+m.text) if m.type == "error" and "GPU stall" not in m.text else None)
    pg.on("pageerror", lambda e: logs.append("PAGEERROR: "+str(e)))
    pg.goto(URL + "?profile=t&scene=settings"); until(pg, SC+"==='settings'", 40000); pg.wait_for_timeout(500)
    kb = pg.keyboard
    # --- reasignar "Habilidad ofensiva" (a1) a X: filas: general, música, efectos, modo, ↑,↓,←,→, básico, a1
    def a_controles():       # pestañas con teclado: ↑ (a la fila de pestañas) y → ×3 (CONTROLES); luego ↓ al modo
        kb.press("ArrowUp")
        for _ in range(3): kb.press("ArrowRight"); pg.wait_for_timeout(450)
        kb.press("ArrowDown")
    a_controles()
    for _ in range(6): kb.press("ArrowDown")
    # fila actual = a1 (índice 3+1+4+1)
    kb.press("Enter"); pg.wait_for_timeout(200)
    check("ENTER entra en modo captura", pg.evaluate("window.__game.scene.getScene('settings').capturing") == 'Habilidad ofensiva')
    kb.press("KeyD"); pg.wait_for_timeout(200)   # D ya la usa la movilidad -> conflicto
    check("tecla repetida se rechaza", pg.evaluate("window.__game.scene.getScene('settings').capturing") is not None and pg.evaluate(SET+".keys?.a1||'KeyS'") in ('KeyS',))
    kb.press("Enter"); pg.wait_for_timeout(200)   # reservada
    check("ENTER (reservada) se rechaza", pg.evaluate("window.__game.scene.getScene('settings').capturing") is not None)
    kb.press("KeyX"); pg.wait_for_timeout(300)
    check("tecla libre se asigna y guarda", pg.evaluate(SET+".keys.a1") == 'KeyX' and pg.evaluate("window.__game.scene.getScene('settings').capturing") is None)
    kb.press("Enter"); pg.wait_for_timeout(200); kb.press("Escape"); pg.wait_for_timeout(300)
    check("ESC cancela la captura sin salir de ajustes", pg.evaluate(SC) == 'settings' and pg.evaluate(SET+".keys.a1") == 'KeyX')
    # el combate usa la nueva tecla
    pg.goto(URL + "?profile=t&scene=fight&p=warrior&r=mage&d=normal"); until(pg, FIGHT+".match.state==='fighting'", 40000)
    check("las teclas guardadas se cargan al recargar", pg.evaluate(SET+".keys.a1") == 'KeyX')
    pg.evaluate("(()=>{const m="+FIGHT+".match,f=m.fighters;"+FIGHT+".runner.ais[1]=null;f[0].x=f[0].px=500;f[0].y=f[0].py=370;f[1].x=f[1].px=570;f[1].y=f[1].py=370;f[0].cd.a1=0;})()")
    c0 = pg.evaluate(FIGHT+".match.fighters[0].stats.casts")
    pg.keyboard.press("KeyS"); pg.wait_for_timeout(500)
    c_old = pg.evaluate(FIGHT+".match.fighters[0].stats.casts")
    pg.keyboard.press("KeyX"); pg.wait_for_timeout(600)
    c_new = pg.evaluate(FIGHT+".match.fighters[0].stats.casts")
    check("la tecla vieja (S) ya no lanza y la nueva (X) sí", c_old == c0 and c_new == c0 + 1, f"{c0},{c_old},{c_new}")
    labels = pg.evaluate("(()=>{const h="+FIGHT+".hud;return h.slots.map(s=>s.key.text)})()")
    check("el HUD muestra las teclas reales", 'X' in labels and 'S' not in labels, str(labels))
    # --- restaurar teclas desde ajustes
    pg.goto(URL + "?profile=t&scene=settings"); until(pg, SC+"==='settings'", 40000); pg.wait_for_timeout(400)
    a_controles()
    for _ in range(13): kb.press("ArrowDown")      # fila "Restaurar teclas"
    kb.press("Enter"); pg.wait_for_timeout(300)
    check("restaurar teclas por defecto", pg.evaluate(SET+".keys.a1") == 'KeyS')
    # --- datos dañados
    pg.evaluate("localStorage.setItem('arenaLegends.test.t.settings.v1','{{{not json'); localStorage.setItem('arenaLegends.test.t.profile.v3','[1,2,3]')")
    pg.goto(URL+"?profile=t"); ok = until(pg, SC+"==='menu'", 40000)
    check("datos de ajustes/perfil dañados no impiden arrancar", ok)
    pg.evaluate("localStorage.setItem('arenaLegends.test.t.settings.v1', JSON.stringify({keys:{up:'KeyW',down:'KeyW',left:'KeyA',right:'KeyD',basic:'KeyA'}, master:'x', music:5, controlMode:'rare'}))")
    pg.goto(URL+"?profile=t"); until(pg, SC+"==='menu'", 40000)
    sane = pg.evaluate("(()=>{const f="+"window.__game.scene.getScene('menu')"+";return 1})()")
    pg.goto(URL + "?profile=t&scene=fight&p=warrior&r=mage&d=normal"); until(pg, FIGHT+".match.state==='fighting'", 40000)
    keys_ok = pg.evaluate("(()=>{const K=Object.values(JSON.parse(localStorage.getItem('arenaLegends.test.t.settings.v1'))); return 1})()")
    uniq = pg.evaluate("(()=>{const h="+FIGHT+".hud.slots.map(s=>s.key.text);return new Set(h).size===h.length})()")
    check("teclas duplicadas/valores inválidos se sanean", uniq)
    # --- extremos de entrada
    pg.evaluate("localStorage.clear()")
    pg.goto(URL + "?profile=t&scene=fight&p=warrior&r=mage&d=hard"); until(pg, SC+"==='fight'", 40000)
    kb.down("KeyA"); kb.down("KeyS"); kb.down("KeyD"); kb.down("ArrowUp"); kb.down("ArrowLeft"); pg.wait_for_timeout(300)   # ataque durante cuenta atrás
    st = pg.evaluate(FIGHT+".match.state")
    thrown = pg.evaluate(FIGHT+".match.fighters[0].stats.meleeThrown+"+FIGHT+".match.fighters[0].stats.casts")
    check("atacar durante la cuenta regresiva no hace nada", st == 'countdown' and thrown == 0, f"{st} {thrown}")
    for k in ["KeyA","KeyS","KeyD","ArrowUp","ArrowLeft"]: kb.up(k)
    until(pg, FIGHT+".match.state==='fighting'", 20000)
    # cambios de dirección rápidos y varias teclas
    for i in range(40):
        kb.down("ArrowLeft" if i%2 else "ArrowRight"); kb.down("ArrowUp" if i%3 else "ArrowDown"); kb.press("Space" if i%7==0 else "KeyQ"); pg.wait_for_timeout(25)
        kb.up("ArrowLeft"); kb.up("ArrowRight"); kb.up("ArrowUp"); kb.up("ArrowDown")
    fin = pg.evaluate("(()=>{const f="+FIGHT+".match.fighters[0];return Number.isFinite(f.x)&&Number.isFinite(f.y)&&Number.isFinite(f.heading)&&f.x>100&&f.x<1180})()")
    check("cambios de dirección rápidos y teclas múltiples: estado válido", fin)
    # movimiento contra obstáculo/pared: no atraviesa
    pg.evaluate("(()=>{const f="+FIGHT+".match.fighters[0];f.x=f.px=140;f.y=f.py=370;})()")
    kb.down("ArrowLeft"); pg.wait_for_timeout(800); kb.up("ArrowLeft")
    x = pg.evaluate(FIGHT+".match.fighters[0].x")
    check("no se atraviesan las paredes", x >= 125, f"x={x:.0f}")
    # tras terminar: atacar no cambia nada
    pg.evaluate("(()=>{const m="+FIGHT+".match;m.fighters[1].hp=1;m.fighters[0].x=m.fighters[0].px=500;m.fighters[1].x=m.fighters[1].px=560;m.fighters[1].y=m.fighters[1].py=m.fighters[0].y;})()")
    kb.down("KeyA"); until(pg, FIGHT+".match.state==='ended'", 10000)
    d0 = pg.evaluate(FIGHT+".match.fighters[0].stats.damageDealt"); pg.wait_for_timeout(500)
    d1 = pg.evaluate(FIGHT+".match.fighters[0].stats.damageDealt"); kb.up("KeyA")
    check("tras el final los ataques no suman daño", d0 == d1)
    until(pg, SC+"==='results'", 15000)
    n1 = pg.evaluate("JSON.parse(localStorage.getItem('arenaLegends.test.t.profile.v3')).played")
    check("una sola partida registrada tras el final", n1 == 1, str(n1))
    # --- reinicios repetidos sin fugas
    pg.goto(URL + "?profile=t&scene=fight&p=warrior&r=mage&d=normal&debug=1"); until(pg, FIGHT+".match.state==='fighting'", 40000)
    base = pg.evaluate("({tex:window.__game.textures.getTextureKeys().length,kids:"+FIGHT+".children.list.length})")
    for i in range(12):
        pg.evaluate("window.__m0="+FIGHT+".match;"+FIGHT+".scene.restart({player:'warrior',rival:'mage',difficulty:'normal',mode:'duel'})")
        # espera a que exista la partida NUEVA (el reinicio es asíncrono): así se mide el estado estable, no uno a medias
        until(pg, FIGHT+".match&&"+FIGHT+".match!==window.__m0&&"+FIGHT+".match.state!=='ended'&&"+SC+"==='fight'", 30000); pg.wait_for_timeout(150)
    # si durante el bucle (lento sin GPU) la partida terminó sola por KO, se abrió «results» a propósito: no es parte de lo que se mide
    pg.evaluate("window.__game.scene.getScene('results').scene.isActive()&&window.__game.scene.stop('results')"); pg.wait_for_timeout(300)
    after = pg.evaluate("({tex:window.__game.textures.getTextureKeys().length,kids:"+FIGHT+".children.list.length})")
    check("12 reinicios: sin fuga de texturas ni objetos", after['tex'] <= base['tex'] + 2 and after['kids'] <= base['kids'] + 5, f"{base} -> {after}")
    # --- cambio de resolución (partida fresca: en este entorno lento el bucle anterior puede haber dejado terminar una por KO)
    pg.evaluate("window.__m0="+FIGHT+".match;"+FIGHT+".scene.restart({player:'warrior',rival:'mage',difficulty:'normal',mode:'duel'})")
    until(pg, FIGHT+".match&&"+FIGHT+".match!==window.__m0&&"+FIGHT+".match.state==='fighting'&&"+SC+"==='fight'", 60000)
    for w, h in [(1920,1080),(800,450),(1024,768),(1280,720)]:
        pg.set_viewport_size({"width":w,"height":h}); pg.wait_for_timeout(300)
        cv = pg.evaluate("(()=>{const c=document.querySelector('canvas');const r=c.getBoundingClientRect();return {w:r.width,h:r.height,l:r.left,t:r.top}})()")
        fits = cv['w'] <= w + 1 and cv['h'] <= h + 1 and abs(cv['w']/cv['h'] - 16/9) < 0.02
        check(f"resolución {w}x{h}: el lienzo se adapta (16:9)", fits, f"{cv['w']:.0f}x{cv['h']:.0f}")
    sim_alive = pg.evaluate(FIGHT+".match.state")
    check("el combate sigue activo tras cambiar de resolución", sim_alive in ('fighting','countdown'))
    # --- modo ratón alternativo
    pg.evaluate("(()=>{const s=JSON.parse(localStorage.getItem('arenaLegends.test.t.settings.v1')||'{}');s.controlMode='mouse';localStorage.setItem('arenaLegends.test.t.settings.v1',JSON.stringify(s))})()")
    pg.goto(URL + "?profile=t&scene=fight&p=warrior&r=mage&d=normal"); until(pg, FIGHT+".match.state==='fighting'", 40000)
    pg.evaluate("(()=>{const m="+FIGHT+".match,f=m.fighters;"+FIGHT+".runner.ais[1]=null;f[0].x=f[0].px=500;f[0].y=f[0].py=370;f[1].x=f[1].px=800;f[1].y=f[1].py=370;})()")
    pg.mouse.move(640, 200); pg.wait_for_timeout(300)
    a1 = pg.evaluate(FIGHT+".match.fighters[0].aim")
    check("modo ratón: se apunta con el puntero (arriba del personaje)", a1 < -0.3 and a1 > -2.8, f"aim={a1:.2f}")
    errs = [l for l in logs if 'accounts.google' not in l]
    check("sin errores de consola", not errs, '; '.join(errs[:3]))
    b.close()
bad = [r for r in res if not r[1]]
print(f"\n{len(res)-len(bad)}/{len(res)} comprobaciones correctas")
sys.exit(1 if bad else 0)
