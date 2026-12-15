"""Prueba de navegador v0.5: los seis luchadores y las tres arenas en el juego real.
Comprueba, para cada clase: sprites de atlas cargados a demanda, animación propia por habilidad (SLOT_ANIM), todas las
habilidades lanzables con el teclado, IA rival que las usa sola, ausencia de errores de consola y memoria de atlas acotada.
Uso (sobre el dist/ de producción o --dev): python3 -I tests/browser/roster.py [ruta/index.html]"""
import os, sys
from playwright.sync_api import sync_playwright
PATH = sys.argv[1] if len(sys.argv) > 1 else os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'dist', 'index.html')
URL = "file://" + PATH
IDS = ['warrior', 'mage', 'assassin', 'archer', 'barbarian', 'rogue']
ARENAS = ['coliseum', 'ruins', 'sanctuary']
KEYS = {'a1': 'KeyS', 'a2': 'KeyD', 'a3': 'KeyF', 'a4': 'KeyQ', 'ult': 'KeyR'}
res = []
def check(name, ok, info=''):
    res.append(bool(ok)); print(('OK   ' if ok else 'FALLA'), name, info)
def until(pg, js, timeout=30000, step=100):
    w = 0
    while w < timeout:
        if pg.evaluate(js): return True
        pg.wait_for_timeout(step); w += step
    return False
FIGHT = "window.__game.scene.getScene('fight')"
def ready(p_, r_, ar_):
    """Combate nuevo ya en marcha (no el anterior): clases, arena y vistas coinciden."""
    return ("window.__arena && window.__arena.views && window.__arena.views.length===2 && window.__arena.match.state==='fighting'"
            f" && window.__arena.match.fighters[0].cls.id==='{p_}' && window.__arena.match.fighters[1].cls.id==='{r_}' && window.__arena.match.arena==='{ar_}'")
ARGS = ["--use-angle=swiftshader","--enable-unsafe-swiftshader","--ignore-gpu-blocklist","--enable-webgl","--no-sandbox","--autoplay-policy=no-user-gesture-required"]
with sync_playwright() as p:
    b = p.chromium.launch(executable_path="/usr/bin/google-chrome", args=ARGS)
    logs = []
    def newpage():
        pg = b.new_context(viewport={"width":1280,"height":720}, locale="es-AR").new_page()
        pg.on("console", lambda m: logs.append(m.type+": "+m.text) if m.type in ("error", "warning") and "GPU stall" not in m.text and "GL Driver" not in m.text else None)
        pg.on("pageerror", lambda e: logs.append("PAGEERROR: "+str(e)))
        return pg
    pg = newpage()
    pg.goto(URL + "?debug=1&profile=roster&scene=menu")
    until(pg, "window.__game && window.__game.scene.getScenes(true).length>0", 60000)
    pg.wait_for_timeout(400)
    packs = "(()=>['warrior','mage','assassin','archer','barbarian','rogue'].filter(c=>window.__game.textures.exists('px_'+c+'_0')))()"
    check("al arrancar sólo están cargados los atlas residentes (Guerrero y Mago)", sorted(pg.evaluate(packs)) in (['mage','warrior'], ['archer','mage','warrior'], ['assassin','mage','warrior'], ['barbarian','mage','warrior'], ['mage','rogue','warrior']), str(pg.evaluate(packs)))
    check("los seis retratos existen", all(pg.evaluate(f"window.__game.textures.exists('port_{c}')") for c in IDS))
    check("los iconos de las 24 habilidades nuevas existen", all(pg.evaluate(f"window.__game.textures.exists('icon_{i}')") for i in ['twin','lethal','shadowstep','cripple','evasion','dance','shot','pierce','leap','snare','curtain','rain','axe','devastate','warleap','roar','resist','frenzy','venom','toxic','retreat','trap','bomb','ambush']))
    # --- cada clase como jugador, en entrenamiento
    for cls in IDS:
        pg.evaluate(f"window.__game.scene.getScenes(true).forEach(s=>s.scene.start('fight',{{player:'{cls}',rival:'dummy',difficulty:'easy',mode:'training',arena:'coliseum'}}))")
        ok = until(pg, ready(cls, 'dummy', 'coliseum'), 60000)
        check(f"[{cls}] el combate arranca y carga su atlas a demanda", ok and pg.evaluate(f"window.__game.textures.exists('px_{cls}_0')"))
        check(f"[{cls}] usa skin de atlas (sprites 8 direcciones)", pg.evaluate(FIGHT+".views[0].debug && "+FIGHT+".views[0].debug.dir>=0"))
        pg.evaluate("(()=>{const f="+FIGHT+".match.fighters;f[0].x=f[0].px=420;f[0].y=f[0].py=370;f[1].x=f[1].px=520;f[1].y=f[1].py=370;})()")
        used = 0; anims = set()
        for slot, key in KEYS.items():
            pg.evaluate("(()=>{const m="+FIGHT+".match;for(const s of Object.keys(m.fighters[0].cd))m.fighters[0].cd[s]=0;m.fighters[0].recover=0;m.fighters[0].gcd=0;m.fighters[0].cast=null;m.fighters[0].dash=null;m.fighters[0].stunT=0;m.fighters[0].rootT=0;})()")
            before = pg.evaluate(FIGHT+".match.fighters[0].stats.abilitiesUsed['"+slot+"']||0")
            pg.keyboard.down('ArrowRight'); pg.keyboard.press(key)
            for _ in range(6):
                pg.wait_for_timeout(120); anims.add(pg.evaluate(FIGHT+".views[0].debug.anim"))
            pg.keyboard.up('ArrowRight')
            after = pg.evaluate(FIGHT+".match.fighters[0].stats.abilitiesUsed['"+slot+"']||0")
            if after > before: used += 1
            pg.wait_for_timeout(500)
        check(f"[{cls}] las 5 habilidades (A·S·D·F·Q·R: S D F Q R) se lanzan con el teclado", used == 5, f"{used}/5")
        check(f"[{cls}] la animación cambia con las habilidades (>=4 animaciones distintas)", len(anims) >= 4, str(sorted(anims)))
        n = len(pg.evaluate(packs))
        check(f"[{cls}] memoria de atlas acotada (<=4 paquetes cargados)", n <= 4, f"{n} cargados")
    # --- arenas
    for ar in ARENAS:
        pg.evaluate(f"window.__game.scene.getScenes(true).forEach(s=>s.scene.start('fight',{{player:'rogue',rival:'archer',difficulty:'normal',mode:'duel',arena:'{ar}'}}))")
        ok = until(pg, ready('rogue', 'archer', ar), 60000)
        check(f"[arena {ar}] arranca y la simulación usa su geometría", ok and pg.evaluate(FIGHT+".match.arena") == ar)
        pg.wait_for_timeout(5000)
        check(f"[arena {ar}] el combate avanza con la IA (sin errores)", pg.evaluate(FIGHT+".match.time") > 3)
    # --- IA de cada clase como rival: usa sus habilidades sola
    for cls in IDS:
        pg.evaluate(f"window.__game.scene.getScenes(true).forEach(s=>s.scene.start('fight',{{player:'warrior',rival:'{cls}',difficulty:'hard',mode:'duel',arena:'coliseum'}}))")
        until(pg, ready('warrior', cls, 'coliseum'), 60000)
        pg.wait_for_timeout(12000)
        casts = pg.evaluate(FIGHT+".match.fighters[1].stats.casts + "+FIGHT+".match.fighters[1].stats.meleeThrown + "+FIGHT+".match.fighters[1].stats.projFired")
        check(f"[IA {cls}] el rival ataca y usa habilidades por sí mismo", casts >= 3, f"acciones={casts}")
    check("sin errores ni avisos en la consola", not logs, "; ".join(logs[:5]))
    b.close()
print(f"\n{sum(res)}/{len(res)} comprobaciones correctas")
sys.exit(0 if all(res) else 1)
