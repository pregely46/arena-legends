"""Capturas reales de la v0.6 (nuevas pantallas, idiomas, espejos de equipo, resultados con ascenso, móvil en horizontal).
Uso: python3 -I tools/capture/v06.py <index.html> <carpeta>      (dist/ de producción; usa ?debug=1 sólo para sembrar datos)"""
import sys, os, io, json
from playwright.sync_api import sync_playwright
from PIL import Image
path, out = sys.argv[1], sys.argv[2]; os.makedirs(out, exist_ok=True)
ARGS = ["--use-angle=swiftshader","--enable-unsafe-swiftshader","--ignore-gpu-blocklist","--enable-webgl","--no-sandbox","--autoplay-policy=no-user-gesture-required"]
SC = "(()=>{const s=window.__game.scene.getScenes(true);return s.length?s[0].scene.key:null})()"
FIGHT = "window.__game.scene.getScene('fight')"
URL = "file://" + path
def save(pg, name):
    im = Image.open(io.BytesIO(pg.screenshot())).convert('RGB'); im.save(f"{out}/{name}.jpg", quality=84); print('shot', name)
def seed(pg):
    pg.evaluate("""()=>{const M=window.__META; const cls=['warrior','mage','assassin','archer','barbarian','rogue'];
      for(let i=0;i<14;i++){ M.recordMatch({id:'seed'+i,mode:i%3?'ranked':'casual',ranked:!!(i%3),player:cls[i%6],rival:cls[(i+2)%6],diff:i%2?'normal':'easy',arena:['coliseum','ruins','sanctuary'][i%3],winner:i%4===3?1:0,time:70+i*5,dealt:900+i*20,taken:500,interrupts:i%3,ultInterrupts:i%2,dodges:3,bigDodges:i%2,projFired:10,projHit:6,meleeThrown:8,meleeHit:5,hpFrac:0.5}); } }""")
def go(pg, name, data=None):
    pg.evaluate("([n,d])=>{const g=window.__game; g.scene.getScenes(true).forEach(s=>g.scene.stop(s.scene.key)); g.scene.start(n,d||undefined)}", [name, data])
    pg.wait_for_function(SC + f"==='{name}'", timeout=15000); pg.wait_for_timeout(1400)
def fighting(pg):
    pg.wait_for_function(FIGHT + ".match && " + FIGHT + ".match.state==='fighting'", timeout=60000)

with sync_playwright() as p:
    br = p.chromium.launch(executable_path="/usr/bin/google-chrome", args=ARGS)
    # ---------- escritorio, varios idiomas
    for lang, loc in [('es', 'es-AR'), ('en', 'en-US'), ('pt', 'pt-BR'), ('fr', 'fr-FR'), ('it', 'it-IT'), ('de', 'de-DE')]:
        ctx = br.new_context(viewport={"width": 1280, "height": 720}, locale=loc); pg = ctx.new_page()
        pg.goto(URL + "?profile=shot&debug=1"); pg.wait_for_function(SC + "==='menu'", timeout=60000); pg.wait_for_timeout(500)
        seed(pg)
        go(pg, 'menu'); save(pg, f"{lang}_menu")
        if lang == 'es':
            for n, d, f in [('characters', None, 'characters'), ('profile', None, 'perfil'), ('profile', {'tab': 'custom'}, 'perfil_personalizar'), ('ranking', None, 'clasificacion_rangos'), ('ranking', {'tab': 'history'}, 'clasificacion_historial'), ('ranking', {'tab': 'classes'}, 'clasificacion_personajes'), ('challenges', None, 'desafios'), ('achievements', None, 'logros'), ('settings', None, 'ajustes_general'), ('settings', {'cat': 'graphics'}, 'ajustes_graficos'), ('settings', {'cat': 'access'}, 'ajustes_accesibilidad'), ('settings', {'cat': 'data'}, 'ajustes_datos'), ('tutorial', None, 'tutorial'), ('select', {'mode': 'ranked'}, 'seleccion_clasificatoria')]:
                go(pg, n, d); save(pg, f"es_{f}")
        else:
            go(pg, 'select', {'mode': 'casual'}); save(pg, f"{lang}_seleccion")
            go(pg, 'characters'); save(pg, f"{lang}_personajes")
        ctx.close()
    # ---------- espejos: 6 clases contra su misma clase (azul = jugador, rojo = rival)
    ctx = br.new_context(viewport={"width": 1280, "height": 720}, locale='es-AR'); pg = ctx.new_page()
    tiles = []
    for c in ['warrior', 'mage', 'assassin', 'archer', 'barbarian', 'rogue']:
        pg.goto(URL + f"?profile=shot&debug=1&scene=fight&p={c}&r={c}&d=easy"); fighting(pg)
        pg.evaluate("(()=>{const f=" + FIGHT + ";f.runner.ais[1]=null;const m=f.match.fighters;m[0].x=m[0].px=470;m[0].y=m[0].py=430;m[1].x=m[1].px=810;m[1].y=m[1].py=430;m[0].locked=m[1].locked=true;})()")
        pg.wait_for_timeout(700)
        im = Image.open(io.BytesIO(pg.screenshot())).convert('RGB'); im.save(f"{out}/espejo_{c}.jpg", quality=86); print('shot espejo', c)
        tiles.append(im.crop((290, 250, 990, 540)))
    W = Image.new('RGB', (1400, 870))
    for i, t in enumerate(tiles): W.paste(t, ((i % 2) * 700, (i // 2) * 290))
    W.save(f"{out}/espejos_montaje.jpg", quality=86); print('montaje de espejos')
    ctx.close()
    # ---------- resultados: victoria casual y clasificatoria con ascenso de rango
    for name, q, seedp in [('resultados_casual', "&scene=fight&p=warrior&r=mage&d=easy", None), ('resultados_ascenso', "&scene=fight&p=warrior&r=mage&d=normal&ranked=1", 492)]:
        ctx = br.new_context(viewport={"width": 1280, "height": 720}, locale='es-AR'); pg = ctx.new_page()
        pg.goto(URL + "?profile=shotr&debug=1"); pg.wait_for_function(SC + "==='menu'", timeout=60000)
        if seedp: pg.evaluate("(p)=>localStorage.setItem('arenaLegends.test.shotr.profile.v3', JSON.stringify({v:3,points:p,bestPoints:p}))", seedp)
        pg.goto(URL + "?profile=shotr&debug=1" + q); fighting(pg)
        pg.evaluate("(()=>{" + FIGHT + ".runner.ais[1]=null;const m=" + FIGHT + ".match,f=m.fighters;f[0].x=f[0].px=500;f[0].y=f[0].py=370;f[1].x=f[1].px=565;f[1].y=f[1].py=370;f[1].hp=20;f[0].locked=true;})()")
        pg.keyboard.down("ArrowRight"); pg.wait_for_timeout(120); pg.keyboard.up("ArrowRight")
        pg.keyboard.down("KeyA"); pg.wait_for_function(FIGHT + ".match.state==='ended'", timeout=10000); pg.keyboard.up("KeyA")
        pg.wait_for_function(SC + "==='results'", timeout=20000)
        pg.wait_for_timeout(1500); save(pg, name + "_a")
        pg.wait_for_timeout(5500); save(pg, name + "_b")
        ctx.close()
    # ---------- teléfono en horizontal (táctil)
    ctx = br.new_context(viewport={"width": 844, "height": 390}, has_touch=True, is_mobile=True, device_scale_factor=2, locale='es-AR'); pg = ctx.new_page()
    pg.goto(URL + "?profile=shotm&debug=1"); pg.wait_for_function(SC + "==='menu'", timeout=60000); pg.wait_for_timeout(500); seed(pg)
    for n, d, f in [('menu', None, 'menu'), ('select', {'mode': 'ranked'}, 'seleccion'), ('profile', None, 'perfil'), ('ranking', None, 'clasificacion'), ('settings', {'cat': 'controls'}, 'ajustes_controles')]:
        go(pg, n, d); save(pg, f"movil_{f}")
    pg.goto(URL + "?profile=shotm&debug=1&scene=fight&p=archer&r=archer&d=easy"); fighting(pg); pg.wait_for_timeout(800); save(pg, "movil_combate_espejo")
    ctx.close(); br.close()
