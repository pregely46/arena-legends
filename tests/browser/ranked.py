"""Prueba de navegador: abandono de clasificatorias (no se puede evitar una derrota), amistosas libres, perfil de prueba aislado.
Uso: python3 -I tests/browser/ranked.py [ruta/index.html]"""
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
PK = "arenaLegends.test.t.profile.v3"; NK = "arenaLegends.test.t.pending.v1"
sin_partidas = lambda p: p is None or p.get('played',0)==0
prof = lambda pg: pg.evaluate(f"JSON.parse(localStorage.getItem('{PK}')||'null')")
pend = lambda pg: pg.evaluate(f"localStorage.getItem('{NK}')")
ARGS = ["--use-angle=swiftshader","--enable-unsafe-swiftshader","--ignore-gpu-blocklist","--enable-webgl","--no-sandbox","--autoplay-policy=no-user-gesture-required"]
with sync_playwright() as p:
    b = p.chromium.launch(executable_path="/usr/bin/google-chrome", args=ARGS)
    ctx = b.new_context(viewport={"width":1280,"height":720}, locale="es-AR")
    pg = ctx.new_page(); logs = []
    pg.on("pageerror", lambda e: logs.append(str(e)))
    pg.on("console", lambda m: logs.append(m.text) if m.type == "error" and "GPU stall" not in m.text else None)
    kb = pg.keyboard
    # ---------- perfil sembrado con 300 puntos (en 0 no se puede bajar: nunca hay puntos negativos)
    pg.goto(URL+"?profile=t"); until(pg, SC+"==='menu'")
    pg.evaluate(f"localStorage.setItem('{PK}', JSON.stringify({{v:3,points:300,bestPoints:300}}))")
    # ---------- clasificatoria: pausa sin reiniciar, abandono con confirmación
    pg.goto(URL+"?profile=t&scene=fight&p=warrior&r=mage&d=normal&ranked=1&debug=1")
    check("la clasificatoria empieza", until(pg, FIGHTING))
    pn = pend(pg)
    check("al empezar queda guardada como pendiente", bool(pn) and json.loads(pn)['diff']=='normal', str(pn)[:60])
    kb.press("Escape"); pg.wait_for_timeout(500)
    labels = pg.evaluate("window.__arena.pauseUi.map(o=>o.text||(o.label&&o.label.text)||'').filter(t=>t)")
    check("en clasificatoria NO hay botón REINICIAR", not any('REINICIAR' in t for t in labels), str(labels))
    check("hay botón ABANDONAR (DERROTA)", any('ABANDONAR' in t for t in labels), str(labels))
    kb.press("ArrowDown"); kb.press("Enter"); pg.wait_for_timeout(400)
    check("ENTER en ABANDONAR pide confirmación (aún no se registra)", pg.evaluate("window.__arena.confirming") and sin_partidas(prof(pg)), str(prof(pg)))
    kb.press("Escape"); pg.wait_for_timeout(400)
    check("ESC en la confirmación vuelve a la pausa sin abandonar", pg.evaluate("window.__arena.paused && !window.__arena.confirming") and sin_partidas(prof(pg)))
    kb.press("ArrowDown"); kb.press("Enter"); pg.wait_for_timeout(300)
    check("de nuevo la confirmación", pg.evaluate("window.__arena.confirming"))
    kb.press("ArrowRight"); kb.press("Enter")
    check("abandonar lleva a resultados", until(pg, SC+"==='results'"))
    pf = prof(pg)
    check("se registró UNA derrota clasificatoria", pf and pf['rankedLosses']==1 and pf['played']==1 and pf['points']<300, str(pf and (pf['points'], pf['played'])))
    check("el historial marca el abandono", pf and pf['history'][0].get('abandoned') is True)
    check("el pendiente se borró", not pend(pg), str(pend(pg)))
    # ---------- cerrar/recargar la página en plena clasificatoria
    rating1 = pf['points']
    pg.goto(URL+"?profile=t&scene=fight&p=mage&r=warrior&d=easy&ranked=1&debug=1")
    until(pg, FIGHTING); pg.wait_for_timeout(300)
    check("segunda clasificatoria pendiente", bool(pend(pg)))
    pg.goto(URL+"?profile=t")            # recarga: equivale a cerrar y reabrir
    until(pg, SC+"==='menu'"); pg.wait_for_timeout(600)
    pf = prof(pg)
    check("al reabrir, la partida interrumpida contó como derrota", pf and pf['rankedLosses']==2 and pf['points']<rating1, str(pf and (pf['points'], pf['rankedLosses'])))
    check("el pendiente ya no existe", not pend(pg))
    check("el menú muestra el aviso", pg.evaluate("window.__game.scene.getScene('menu').children.list.some(o=>o.text&&o.text.includes('quedó sin terminar'))"))
    pg.goto(URL+"?profile=t"); until(pg, SC+"==='menu'"); pg.wait_for_timeout(300)
    check("recargar otra vez no penaliza de nuevo", prof(pg)['rankedLosses']==2)
    # ---------- amistosa y entrenamiento: salida libre, sin registro
    n = prof(pg)['played']
    pg.goto(URL+"?profile=t&scene=fight&p=warrior&r=mage&d=normal&debug=1"); until(pg, FIGHTING)
    kb.press("Escape"); pg.wait_for_timeout(400)
    labels = pg.evaluate("window.__arena.pauseUi.map(o=>o.text||(o.label&&o.label.text)||'').filter(t=>t)")
    check("amistosa: REINICIAR y SALIR AL MENÚ disponibles", any('REINICIAR' in t for t in labels) and any('SALIR' in t for t in labels), str(labels))
    check("amistosa: no deja pendiente", not pend(pg))
    kb.press("ArrowDown"); kb.press("ArrowDown"); kb.press("Enter")
    check("amistosa: salir va al menú sin confirmación", until(pg, SC+"==='menu'"))
    check("amistosa: no se registró nada", prof(pg)['played']==n)
    pg.goto(URL+"?profile=t&scene=fight&mode=training&p=warrior&r=dummy&debug=1"); until(pg, FIGHTING)
    kb.press("Escape"); pg.wait_for_timeout(300); kb.press("ArrowDown"); kb.press("ArrowDown"); kb.press("Enter")
    check("entrenamiento: salir libre", until(pg, SC+"==='menu'") and prof(pg)['played']==n)
    # ---------- aislamiento de perfiles de prueba
    keys = pg.evaluate("Object.keys(localStorage)")
    check("el perfil real (sin prefijo de prueba) no se tocó", not any(k.startswith('arenaLegends.') and not k.startswith('arenaLegends.test.') for k in keys), str(keys))
    check("sin errores de consola", not logs, str(logs[:3]))
    b.close()
print(f"\n{sum(res)}/{len(res)} comprobaciones correctas"); sys.exit(0 if all(res) else 1)
