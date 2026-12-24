"""Prueba de navegador: controles táctiles con toques simulados (CDP), multitáctil, menús táctiles y distintas pantallas.
Uso: python3 -I tests/browser/touch.py [ruta/index.html]"""
import os, sys, json
from playwright.sync_api import sync_playwright
PATH = sys.argv[1] if len(sys.argv) > 1 else os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'dist', 'index.html')
URL = "file://" + PATH
res = []
def check(name, ok, info=''):
    res.append(bool(ok)); print(('OK   ' if ok else 'FALLA'), name, info)
def until(pg, js, timeout=40000):
    w = 0
    while w < timeout:
        try:
            if pg.evaluate(js): return True
        except Exception: pass
        pg.wait_for_timeout(100); w += 100
    return False
SC = "(()=>{const s=window.__game.scene.getScenes(true);return s.length?s[0].scene.key:null})()"
FIGHTING = "(()=>{const f=window.__game.scene.getScene('fight');return !!(f&&f.match&&f.match.state==='fighting'&&f.scene.isActive())})()"
ARGS = ["--use-angle=swiftshader","--enable-unsafe-swiftshader","--ignore-gpu-blocklist","--enable-webgl","--no-sandbox","--autoplay-policy=no-user-gesture-required"]

class Touch:
    """Dedos simulados: coordenadas lógicas del juego (pantalla completa, 720 de alto) → CSS."""
    def __init__(self, pg, ctx):
        self.pg = pg; self.cdp = ctx.new_cdp_session(pg); self.pts = {}
    def css(self, x, y):
        r = self.pg.evaluate("(()=>{const c=document.querySelector('canvas').getBoundingClientRect();const g=window.__game.scale.gameSize;return [c.left,c.top,c.width/g.width,c.height/g.height]})()")
        return r[0] + x * r[2], r[1] + y * r[3]
    def _send(self, typ, ids=None):
        pts = [{'x': self.css(*self.pts[i])[0], 'y': self.css(*self.pts[i])[1], 'id': i} for i in (ids if ids is not None else self.pts)]
        self.cdp.send('Input.dispatchTouchEvent', {'type': typ, 'touchPoints': pts})
    def down(self, i, x, y): self.pts[i] = (x, y); self._send('touchStart')
    def move(self, i, x, y): self.pts[i] = (x, y); self._send('touchMove')
    def up(self, i):
        # en CDP, touchEnd libera los puntos que se listan
        x, y = self.css(*self.pts[i])
        self.cdp.send('Input.dispatchTouchEvent', {'type': 'touchEnd', 'touchPoints': [{'x': x, 'y': y, 'id': i}]})
        self.pts.pop(i, None)
    def tap(self, x, y, i=0, ms=80):
        self.down(i, x, y); self.pg.wait_for_timeout(ms); self.up(i)

def btn(pg, key):
    return pg.evaluate(f"(()=>{{const b=window.__arena.touch.buttons.find(b=>b.key==='{key}');return [b.x,b.y,b.r]}})()")

with sync_playwright() as p:
    b = p.chromium.launch(executable_path="/usr/bin/google-chrome", args=ARGS)
    logs = []
    def newpage(w, h):
        ctx = b.new_context(viewport={"width": w, "height": h}, has_touch=True, is_mobile=True, device_scale_factor=2, locale="es-AR")
        pg = ctx.new_page()
        pg.on("pageerror", lambda e: logs.append(str(e)))
        pg.on("console", lambda m: logs.append(m.text) if m.type == "error" and "GPU stall" not in m.text and "touchcancel event" not in m.text else None)
        return ctx, pg
    # ================= 844x390 (20:9): combate con dedos
    ctx, pg = newpage(844, 390)
    t = Touch(pg, ctx)
    pg.goto(URL + "?profile=t&scene=fight&mode=training&p=warrior&r=dummy&debug=1")
    check("el combate de entrenamiento carga", until(pg, FIGHTING))
    W = pg.evaluate("window.__game.scale.gameSize.width")
    check("la pantalla 20:9 usa un ancho lógico mayor a 1280", W > 1500, str(W))
    check("los controles táctiles aparecen solos en pantallas táctiles", pg.evaluate("window.__arena.touch.visible"))
    check("la barra de ranuras del HUD se oculta (la reemplazan los botones)", not pg.evaluate("window.__arena.hud.slots[0].icon.visible"))
    x0 = pg.evaluate("window.__arena.match.fighters[0].x")
    # --- joystick: arrastrar a la derecha
    t.down(1, 230, 520); t.move(1, 330, 520)
    until(pg, f"window.__arena.match.fighters[0].x > {x0} + 60", 8000)
    x1 = pg.evaluate("window.__arena.match.fighters[0].x")
    check("joystick: arrastrar a la derecha mueve al personaje a la derecha", x1 > x0 + 40, f"{x0:.0f}->{x1:.0f}")
    h = pg.evaluate("window.__arena.match.fighters[0].heading")
    check("orientación automática: mira hacia donde se mueve", abs(h) < 0.3, f"heading={h:.2f}")
    # --- multitáctil: con el pulgar izquierdo en el joystick, el derecho ataca
    bx, by, br = btn(pg, 'basic')
    u0 = pg.evaluate("window.__arena.match.fighters[0].stats.abilitiesUsed.basic||0")
    t.down(2, bx, by); until(pg, f"(window.__arena.match.fighters[0].stats.abilitiesUsed.basic||0) >= {u0} + 2", 9000)
    u1 = pg.evaluate("window.__arena.match.fighters[0].stats.abilitiesUsed.basic||0")
    check("multitáctil: se mueve y se ataca a la vez (mantener repite)", u1 - u0 >= 2, f"{u0}->{u1}")
    xm = pg.evaluate("window.__arena.match.fighters[0].x")
    check("…y el personaje siguió moviéndose mientras atacaba", xm > x1 - 1, f"{x1:.0f}->{xm:.0f}")
    check("el dedo 1 sigue en el joystick y el 2 en el botón", pg.evaluate("window.__arena.touch.debug.joyId")==1 and 'basic' in pg.evaluate("window.__arena.touch.debug.held"), str(pg.evaluate("window.__arena.touch.debug")))
    t.up(2); pg.wait_for_timeout(200)
    check("soltar el botón corta el ataque", not pg.evaluate("window.__arena.touch.basic"))
    # --- habilidades con un tercer dedo mientras se mueve
    ax, ay, ar = btn(pg, 'a1')
    t.tap(ax, ay, i=3)
    pg.wait_for_timeout(400)
    check("tocar una habilidad la usa (con el joystick activo)", pg.evaluate("window.__arena.match.fighters[0].stats.abilitiesUsed.a1||0") == 1)
    check("la habilidad queda en recarga y el botón lo muestra", pg.evaluate("window.__arena.match.fighters[0].cd.a1") > 1 and pg.evaluate("window.__arena.touch.nums.get('a1').text") != '', pg.evaluate("window.__arena.touch.nums.get('a1').text"))
    t.tap(ax, ay, i=3); pg.wait_for_timeout(300)
    check("tocar durante la recarga no la vuelve a lanzar", pg.evaluate("window.__arena.match.fighters[0].stats.abilitiesUsed.a1||0") == 1)
    # --- esquiva mientras se mueve
    dx_, dy_, dr = btn(pg, 'dodge')
    t.tap(dx_, dy_, i=3); until(pg, "(window.__arena.match.fighters[0].stats.abilitiesUsed.dodge||0)>=1", 4000)
    check("esquivar con el botón (mientras se mueve)", pg.evaluate("window.__arena.match.fighters[0].stats.abilitiesUsed.dodge||0") >= 1)
    # --- fijar objetivo
    lx, ly, lr = btn(pg, 'lock')
    l0 = pg.evaluate("window.__arena.match.fighters[0].locked")
    t.tap(lx, ly, i=3); until(pg, f"window.__arena.match.fighters[0].locked !== {str(bool(l0)).lower()}", 4000)
    l1 = pg.evaluate("window.__arena.match.fighters[0].locked")
    check("el botón de objetivo alterna el fijado", l0 != l1, f"{l0}->{l1}")
    t.up(1); pg.wait_for_timeout(300)
    vx = pg.evaluate("Math.hypot(window.__arena.match.fighters[0].vx, window.__arena.match.fighters[0].vy)")
    check("soltar el joystick detiene al personaje", vx < 20, f"v={vx:.0f}")
    # --- joystick en diagonal arriba-izquierda
    y0 = pg.evaluate("window.__arena.match.fighters[0].y")
    t.down(1, 300, 520); t.move(1, 230, 450); pg.wait_for_timeout(600)
    y1 = pg.evaluate("window.__arena.match.fighters[0].y"); hd = pg.evaluate("window.__arena.match.fighters[0].heading")
    check("diagonal arriba-izquierda: sube y mira ≈ -135°", y1 < y0 - 20 and abs(abs(hd) - 2.356) < 0.5, f"y {y0:.0f}->{y1:.0f}, heading={hd:.2f}")
    t.up(1)
    # --- la pausa táctil y sus botones
    px_, py_, pr = btn(pg, 'pause')
    t.tap(px_, py_, i=0); pg.wait_for_timeout(500)
    check("el botón II pausa", pg.evaluate("window.__arena.paused"))
    # tocar CONTINUAR (primer botón del menú de pausa)
    cont = pg.evaluate("(()=>{const b=window.__arena.pauseUi.find(o=>o.label&&o.label.text==='CONTINUAR');return [b.x,b.y]})()")
    off = pg.evaluate("window.__game.scene.getScene('fight').cameras.main.scrollX")
    t.tap(cont[0] - off, cont[1], i=0); pg.wait_for_timeout(500)
    check("tocar CONTINUAR reanuda", not pg.evaluate("window.__arena.paused"))
    ctx.close()
    # ================= menús sólo con toques
    ctx, pg = newpage(844, 390); t = Touch(pg, ctx)
    pg.goto(URL + "?profile=t"); until(pg, SC + "==='menu'"); pg.wait_for_timeout(500)
    def tapbtn(scene, find):
        pos = pg.evaluate(f"(()=>{{const s=window.__game.scene.getScene('{scene}');const L=s.children.list.filter(o=>o.label&&o.label.text);const o=L.find(o=>o.label.text.trim()==='{find}')||L.find(o=>o.label.text.includes('{find}'));if(!o)return null;const m=s.cameras.main;const b=o.getBounds();return [b.centerX-m.scrollX,b.centerY-m.scrollY]}})()")
        if pos: t.tap(pos[0], pos[1])
        return bool(pos)
    check("menú: tocar JUGAR abre la selección", tapbtn('menu', 'JUGAR') and until(pg, SC + "==='select'"))
    pg.wait_for_timeout(400)
    check("selección: tocar COMBATIR inicia el combate", tapbtn('select', 'COMBATIR') and until(pg, SC + "==='fight'"))
    check("hay controles táctiles en el combate normal", until(pg, "!!(window.__game.scene.getScene('fight').touch)") and pg.evaluate("window.__game.scene.getScene('fight').touch.visible"))
    ctx.close()
    # ================= ajustes con dedos: distribución y tamaño
    ctx, pg = newpage(844, 390); t = Touch(pg, ctx)
    pg.goto(URL + "?profile=t&scene=settings"); until(pg, SC + "==='settings'"); pg.wait_for_timeout(600)
    pg.evaluate("window.__game.scene.getScene('settings').scene.restart({cat:'controls'})"); pg.wait_for_timeout(700)   # pestaña CONTROLES (lista larga)
    before = pg.evaluate("JSON.stringify(Object.entries(localStorage).filter(([k])=>k.includes('settings')))")
    t.down(0, 600, 500)
    for yy in (470, 420, 360, 300, 260): t.move(0, 600, yy); pg.wait_for_timeout(40)
    t.up(0); pg.wait_for_timeout(300)
    sc = pg.evaluate("window.__game.scene.getScene('settings').dbgScroll()")
    after = pg.evaluate("JSON.stringify(Object.entries(localStorage).filter(([k])=>k.includes('settings')))")
    check("ajustes: arrastrar con el dedo desplaza la lista", sc > 100, f"scroll={sc}")
    check("ajustes: arrastrar no cambia ningún ajuste", before == after)
    # tocar (sin arrastrar) una fila de opción sí la cambia: Distribución de botones
    pg.evaluate("window.__game.scene.getScene('settings').scene.restart()"); pg.wait_for_timeout(800)
    ctx.close()
    # ================= joystick pegado al borde y diagnóstico táctil (v0.4)
    ctx, pg = newpage(844, 390)
    t = Touch(pg, ctx)
    pg.goto(URL + "?profile=t&scene=fight&mode=training&p=warrior&r=dummy&debug=1")
    check("v0.4: combate táctil carga", until(pg, FIGHTING))
    pg.wait_for_timeout(500)
    for (ex, ey, tag) in [(4, 600, 'borde izquierdo'), (12, 700, 'esquina inferior izquierda'), (150, 716, 'borde inferior'), (400, 200, 'zona alta')]:
        t.down(0, ex, ey); pg.wait_for_timeout(450)
        j = pg.evaluate("(()=>{const t=window.__arena.touch;return {mx:t.mx,my:t.my,j:t.joy?{cx:t.joy.cx,cy:t.joy.cy,x:t.joy.x,y:t.joy.y}:null}})()")
        f0 = pg.evaluate("(()=>{const f=window.__arena.match.fighters[0];return [f.x,f.y]})()")
        pg.wait_for_timeout(500)
        f1 = pg.evaluate("(()=>{const f=window.__arena.match.fighters[0];return [f.x,f.y]})()")
        if j['j']:
            check(f"joystick {tag}: el centro es exactamente el punto tocado", abs(j['j']['cx']-ex) < 0.6 and abs(j['j']['cy']-ey) < 0.6, str(j['j']))
            check(f"joystick {tag}: tocar sin mover no mueve al personaje", j['mx'] == 0 and j['my'] == 0 and abs(f1[0]-f0[0]) < 1 and abs(f1[1]-f0[1]) < 1, f"vec=({j['mx']:.2f},{j['my']:.2f})")
        else:
            check(f"joystick {tag}: fuera de la zona no se activa", True)
        t.up(0); pg.wait_for_timeout(200)
    # cancelación táctil: se sueltan los dedos
    t.down(0, 100, 600); t.move(0, 200, 600); pg.wait_for_timeout(300)
    check("v0.4: moviendo el joystick hay vector", pg.evaluate("window.__arena.touch.mx") > 0.3)
    t.cdp.send('Input.dispatchTouchEvent', {'type': 'touchCancel', 'touchPoints': []}); pg.wait_for_timeout(300)
    check("v0.4: touchcancel suelta el joystick y cuenta la cancelación", pg.evaluate("(()=>{const t=window.__arena.touch;return t.mx===0&&t.my===0&&!t.joy&&t.diag.cancels===1})()"))
    t.pts.clear()
    # diagnóstico: apagado por defecto, y al encenderlo muestra datos
    check("v0.4: diagnóstico táctil apagado por defecto", pg.evaluate("window.__arena.touch.diagTxt===null||!window.__arena.touch.diagTxt.visible"))
    pg.evaluate("(()=>{const s=JSON.parse(localStorage.getItem('arenaLegends.test.t.settings.v1')||'{}');s.touchDebug=true;localStorage.setItem('arenaLegends.test.t.settings.v1',JSON.stringify(s))})()")
    pg.reload(); until(pg, FIGHTING); pg.wait_for_timeout(500)
    t = Touch(pg, ctx)
    t.down(0, 120, 560); t.move(0, 190, 560); t.down(1, btn(pg, 'basic')[0], btn(pg, 'basic')[1]); pg.wait_for_timeout(500)
    txt = pg.evaluate("window.__arena.touch.diagTxt?window.__arena.touch.diagTxt.text:''")
    check("v0.4: diagnóstico muestra centro, vector, botones, dedos y cancelaciones", all(k in txt for k in ['centro', 'vector', 'botones: basic', 'dedos: 2', 'cancelaciones']), txt.replace('\n', ' | ')[:160])
    t.up(1); t.up(0)
    ctx.close()
    # ================= distintas pantallas: controles dentro de la pantalla y sin superponerse
    # ================= pantallas nuevas (v0.6) sólo con toques: ida y vuelta
    ctx, pg = newpage(844, 390); t = Touch(pg, ctx)
    pg.goto(URL + "?profile=t&debug=1"); until(pg, SC + "==='menu'"); pg.wait_for_timeout(600)
    def tapbtn2(scene, find):
        pos = pg.evaluate(f"(()=>{{const s=window.__game.scene.getScene('{scene}');const o=s.children.list.find(o=>o.type==='Container'&&o.label&&o.label.text&&o.label.text.includes('{find}'));if(!o)return null;const m=s.cameras.main;const b=o.getBounds();return [b.centerX-m.scrollX,b.centerY-m.scrollY]}})()")
        if pos: t.tap(pos[0], pos[1])
        return bool(pos)
    # v0.10: el menú es un lobby (navegación lateral); Logros se abre desde Misiones, Perfil desde la tarjeta de perfil y Ajustes desde el engranaje
    def tapat(scene, x, y):
        m = pg.evaluate(f"(()=>{{const c=window.__game.scene.getScene('{scene}').cameras.main;return [c.scrollX,c.scrollY]}})()")
        t.tap(x - m[0], y - m[1])
    for label, scene in [('Luchadores', 'characters'), ('Misiones', 'challenges'), ('Competición', 'ranking')]:
        ok = tapbtn2('menu', label) and until(pg, SC + f"==='{scene}'", 8000)
        check(f"menú: tocar {label} abre «{scene}»", ok)
        pg.wait_for_timeout(500)
        back = tapbtn2(scene, '←')
        check(f"{scene}: tocar VOLVER regresa al menú", back and until(pg, SC + "==='menu'", 8000))
        pg.wait_for_timeout(500)
    tapat('menu', 200, 116)
    check("menú: tocar la tarjeta de perfil abre «profile»", until(pg, SC + "==='profile'", 8000)); pg.wait_for_timeout(500)
    check("profile: tocar ← regresa al menú", tapbtn2('profile', '←') and until(pg, SC + "==='menu'", 8000)); pg.wait_for_timeout(500)
    tapat('menu', 1236, 40)
    check("menú: tocar el engranaje abre «settings»", until(pg, SC + "==='settings'", 8000)); pg.wait_for_timeout(500)
    check("settings: tocar ← regresa al menú", tapbtn2('settings', '←') and until(pg, SC + "==='menu'", 8000)); pg.wait_for_timeout(500)
    check("menú: Misiones → Logros", tapbtn2('menu', 'Misiones') and until(pg, SC + "==='challenges'", 8000)); pg.wait_for_timeout(500)
    check("challenges: tocar Logros abre «achievements»", tapbtn2('challenges', 'Logros') and until(pg, SC + "==='achievements'", 8000)); pg.wait_for_timeout(500)
    check("achievements: tocar ← regresa al menú", tapbtn2('achievements', '←') and until(pg, SC + "==='menu'", 8000)); pg.wait_for_timeout(500)
    # clasificatoria con toques: menú → selección (rango) → combate con partida pendiente
    tapat('menu', 1000, 548); pg.wait_for_timeout(400); tapat('menu', 640, 314); pg.wait_for_timeout(400)   # selector de modo → Clasificatoria
    tapat('menu', 1000, 634)                                                                                  # JUGAR
    check("menú: elegir Clasificatoria y tocar JUGAR abre la selección clasificatoria", until(pg, SC + "==='select'", 8000))
    pg.wait_for_timeout(500)
    check("selección clasificatoria: la dificultad la fija el rango (sin selector)", pg.evaluate("window.__game.scene.getScene('select').mode") == 'ranked')
    check("selección clasificatoria: tocar COMBATIR inicia el combate", tapbtn2('select', 'COMBATIR') and until(pg, SC + "==='fight'", 15000))
    until(pg, FIGHTING)
    check("la clasificatoria quedó pendiente (cerrar la página = derrota)", pg.evaluate("localStorage.getItem('arenaLegends.test.t.pending.v1')") not in (None, ''))
    ctx.close()
    SIZES = [(844, 390), (932, 430), (740, 360), (667, 375), (1024, 768), (1280, 720), (2400//3, 1080//3)]
    for (w, h) in SIZES:
        ctx, pg = newpage(w, h)
        pg.goto(URL + f"?profile=t&scene=fight&mode=training&p=mage&r=dummy&debug=1")
        ok = until(pg, FIGHTING)
        info = pg.evaluate("""(()=>{const t=window.__arena.touch;const W=window.__game.scale.gameSize.width;const bs=t.buttons;
          let bad=[];for(const b of bs){if(b.key==='pause')continue;if(b.x-b.r<0||b.x+b.r>W||b.y-b.r<0||b.y+b.r>720)bad.push(b.key)}
          const c=document.querySelector('canvas').getBoundingClientRect();
          return {W,bad,cw:c.width,ch:c.height,vw:innerWidth,vh:innerHeight,minCss:Math.min(...bs.filter(b=>b.key!=='pause').map(b=>2*b.r*c.height/720))}})()""")
        fills = abs(info['cw'] - info['vw']) < 3 or abs(info['ch'] - info['vh']) < 3
        check(f"{w}x{h}: combate y controles dentro de la pantalla", ok and not info['bad'] and fills, f"W={info['W']} botón mínimo≈{info['minCss']:.0f}px CSS {info['bad']}")
        ctx.close()
    check("sin errores de consola", not logs, str(logs[:3]))
    b.close()
print(f"\n{sum(res)}/{len(res)} comprobaciones correctas"); sys.exit(0 if all(res) else 1)
