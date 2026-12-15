"""Prueba de navegador del audio v0.5.2 (compilación de PRODUCCIÓN, Chrome real).
Comprueba: nada de música antes del primer gesto; pista de menú tras el gesto; pista de combate activada pero sin sonar; muestras decodificadas;
fundido cruzado menú->combate; volúmenes independientes; los golpes reproducen muestras y bajan la música; sin errores de consola.
No puede comprobar cómo SUENA (no hay parlantes): sólo estado, contadores y valores de ganancia.
Uso: python3 -I tests/browser/audio.py [ruta/index.html]"""
import os, sys, json
from playwright.sync_api import sync_playwright
PATH = sys.argv[1] if len(sys.argv) > 1 else os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'dist', 'index.html')
URL = "file://" + os.path.abspath(PATH)
ARGS = ["--use-angle=swiftshader","--enable-unsafe-swiftshader","--ignore-gpu-blocklist","--enable-webgl","--no-sandbox"]  # SIN --autoplay-policy: se prueba el desbloqueo real
res = []
def check(n, ok, i=''): res.append(bool(ok)); print('OK   ' if ok else 'FALLA', n, i)
def until(pg, js, t=40000):
    w = 0
    while w < t:
        try:
            if pg.evaluate(js): return True
        except Exception: pass
        pg.wait_for_timeout(150); w += 150
    return False
SC = "(()=>{const s=window.__game.scene.getScenes(true);return s.length?s[0].scene.key:null})()"
with sync_playwright() as p:
    b = p.chromium.launch(executable_path="/usr/bin/google-chrome", args=ARGS)
    logs = []
    def page(settings=None, q=''):
        ctx = b.new_context(viewport={"width": 1280, "height": 720}, locale="es-AR")
        if settings: ctx.add_init_script("localStorage.setItem('arenaLegends.test.au.settings.v1', %s)" % json.dumps(json.dumps(settings)))
        pg = ctx.new_page()
        pg.on("pageerror", lambda e: logs.append('PAGEERROR ' + str(e)[:200]))
        pg.on("console", lambda m: logs.append(m.text[:200]) if m.type in ("error", "warning") and "GPU stall" not in m.text else None)
        pg.goto(URL + "?debug=1&profile=au" + q)
        return ctx, pg
    # ---------- 1) arranque: nada de audio antes del primer gesto
    ctx, pg = page()
    check("el menú carga", until(pg, SC + "==='menu'"))
    check("antes del primer gesto no se creó ninguna pista", pg.evaluate("window.__audio.stats.tracksCreated.length") == 0)
    # ---------- 2) primer gesto: menú suena, combate se activa en silencio, muestras decodificadas
    pg.mouse.click(640, 360)
    check("tras el gesto se crea la pista de menú", until(pg, "window.__audio.stats.tracksCreated.includes('menu')"))
    check("la pista de menú está sonando", until(pg, "(()=>{const t=window.__audio.tracks.menu;return t&&!t.el.paused&&t.el.currentTime>0.3})()", 15000),
          str(pg.evaluate("(()=>{const t=window.__audio.tracks.menu;return t?[t.el.paused,t.el.currentTime,t.el.error&&t.el.error.code]:null})()")))
    check("el volumen de la pista de menú sube con fundido (>0.5)", until(pg, "window.__audio.tracks.menu.gain.gain.value>0.5", 8000))
    check("la pista de combate está activada pero no suena", until(pg, "window.__audio.stats.tracksCreated.includes('combat')") and pg.evaluate("window.__audio.tracks.combat.el.paused") and pg.evaluate("window.__audio.tracks.combat.gain.gain.value")<0.05)
    check("se decodificaron las muestras (≥ 60)", until(pg, "window.__audio.stats.sampleKeys>=60", 20000), str(pg.evaluate("window.__audio.stats.sampleKeys")))
    check("los grupos incluyen el impacto de armadura y pasos de las tres arenas", pg.evaluate("['armor','stepR','stepC','stepS','plateM','cloth','slice'].every(g=>window.__audio.groups.has(g))"))
    # ---------- 3) fundido cruzado al entrar en combate
    pg.evaluate("window.__game.scene.start('fight',{player:'warrior',rival:'assassin',difficulty:'normal',mode:'training',ranked:false,arena:'ruins'})")
    check("entra en combate", until(pg, "(()=>{const f=window.__game.scene.getScene('fight');return !!(f&&f.match&&f.match.state==='fighting')})()"))
    check("la pista de combate suena y la de menú se apaga con fundido", until(pg, "(()=>{const a=window.__audio.tracks;return !a.combat.el.paused&&a.combat.gain.gain.value>0.6&&a.menu.gain.gain.value<0.15})()", 12000),
          str(pg.evaluate("(()=>{const a=window.__audio.tracks;return [a.combat.el.paused,a.combat.gain.gain.value,a.menu.gain.gain.value]})()")))
    check("la superficie de pisadas es la de la arena (Ruinas = piedra)", pg.evaluate("window.__audio.surface") == 'ruins')
    # ---------- 4) los efectos usan muestras reales (golpes y pasos) y bajan la música
    pg.evaluate("window.__audio.play('step'); window.__audio.play('roll')")
    sp0 = pg.evaluate("window.__audio.stats.samplePlays")
    pg.wait_for_timeout(120)
    pg.evaluate("window.__audio.play('bigHit', 1)")
    pg.wait_for_timeout(60)
    check("un golpe fuerte reproduce muestras", pg.evaluate("window.__audio.stats.samplePlays") >= sp0 + 2, f"{sp0}->{pg.evaluate('window.__audio.stats.samplePlays')}")
    check("un golpe fuerte baja la música un instante (ducking)", pg.evaluate("window.__audio.stats.ducks") >= 1)
    pg.wait_for_timeout(200)
    # combate natural: el jugador ataca al muñeco de entrenamiento y se oyen pasos/impactos
    pg.evaluate("window.__old=window.__game.scene.getScene('fight').match; window.__game.scene.start('fight',{player:'warrior',rival:'dummy',difficulty:'normal',mode:'training',ranked:false,arena:'coliseum'})")
    until(pg, "(()=>{const f=window.__game.scene.getScene('fight');return !!(f&&f.match&&f.match!==window.__old&&f.match.state==='fighting')})()")
    pg.wait_for_timeout(300)
    n0 = pg.evaluate("window.__audio.stats.samplePlays")
    pg.keyboard.down('ArrowRight'); pg.wait_for_timeout(3000); pg.keyboard.up('ArrowRight')
    n1 = pg.evaluate("window.__audio.stats.samplePlays")
    fs = pg.evaluate("window.__game.scene.getScene('fight').views[0].footsteps")
    check("los pasos siguen los apoyos reales de la animación de carrera (≥ 4 en 3 s)", fs is not None and fs >= 4, str(fs))
    check("caminar dispara muestras de pisadas", n1 >= n0 + 3, f"{n0}->{n1}")
    pg.evaluate("(()=>{const m=window.__game.scene.getScene('fight').match;m.fighters[0].x=m.fighters[1].x-70;m.fighters[0].y=m.fighters[1].y;})()")
    pg.keyboard.down('KeyA'); pg.wait_for_timeout(2500); pg.keyboard.up('KeyA')
    n2 = pg.evaluate("window.__audio.stats.samplePlays")
    check("atacar al muñeco dispara muestras de impacto", n2 > n1 + 1, f"{n1}->{n2}")
    # ---------- 5) volver al menú: fundido inverso
    pg.evaluate("window.__game.scene.start('menu')")
    check("al volver al menú la música de menú regresa y la de combate se apaga", until(pg, "(()=>{const a=window.__audio.tracks;return a.menu.gain.gain.value>0.6&&a.combat.gain.gain.value<0.15})()", 12000))
    ctx.close()
    # ---------- 6) volúmenes independientes
    ctx, pg = page({"master": 0.8, "sfx": 0.25, "music": 0.0})
    until(pg, SC + "==='menu'"); pg.mouse.click(640, 360)
    until(pg, "window.__audio.musicBus")
    g = pg.evaluate("(()=>{const a=window.__audio;return [a.master.gain.value,a.sfxBus.gain.value,a.musicBus.gain.value]})()")
    check("master/efectos/música se aplican por separado", abs(g[0]-0.8)<0.01 and abs(g[1]-0.25)<0.01 and g[2]<0.001, str(g))
    ctx.close()
    ctx, pg = page({"master": 1, "sfx": 1, "music": 1})
    until(pg, SC + "==='menu'"); pg.mouse.click(640, 360); until(pg, "window.__audio.musicBus")
    g = pg.evaluate("window.__audio.musicBus.gain.value")
    check("música al 100 % deja el bus en 0.5 (igual que antes) y los efectos no cambian", abs(g-0.5)<0.01)
    ctx.close()
    # ---------- 7) consola limpia
    bad = [l for l in logs if 'autoplay' not in l.lower()]
    check("sin errores ni avisos de consola", not bad, str(bad[:4]))
    print(sum(res), '/', len(res), 'comprobaciones correctas')
    b.close()
sys.exit(0 if all(res) else 1)
