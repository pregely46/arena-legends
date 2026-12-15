"""Prueba de navegador (PRUEBA AISLADA de la capa de skins): carga una hoja de sprites SINTÉTICA, registra un
paquete para el Guerrero y comprueba que el combate real usa SpriteSkin y que las animaciones siguen al estado.
No usa arte de terceros. Uso: python3 -I tests/browser/skin.py [ruta/index.html]"""
import os, sys
from playwright.sync_api import sync_playwright
PATH = sys.argv[1] if len(sys.argv) > 1 else os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'dist', 'index.html')
res = []
def check(name, ok, info=''):
    res.append(bool(ok)); print(('OK   ' if ok else 'FALLA'), name, info)
def until(pg, js, timeout=30000):
    w = 0
    while w < timeout:
        if pg.evaluate(js): return True
        pg.wait_for_timeout(100); w += 100
    return False
ARGS = ["--use-angle=swiftshader","--enable-unsafe-swiftshader","--ignore-gpu-blocklist","--enable-webgl","--no-sandbox","--autoplay-policy=no-user-gesture-required"]
with sync_playwright() as p:
    b = p.chromium.launch(executable_path="/usr/bin/google-chrome", args=ARGS)
    pg = b.new_context(viewport={"width":1280,"height":720}, locale="es-AR").new_page()
    logs = []
    pg.on("pageerror", lambda e: logs.append(str(e)))
    pg.on("console", lambda m: logs.append(m.text) if m.type == "error" and "GPU stall" not in m.text else None)
    pg.goto("file://"+PATH+"?debug=1&scene=menu")
    until(pg, "window.__game && window.__game.scene.getScenes(true).length>0", 40000)
    ok = pg.evaluate("""()=>{
      const c=document.createElement('canvas'); c.width=64*8; c.height=64*9; const x=c.getContext('2d');
      for(let r=0;r<9;r++)for(let f=0;f<8;f++){x.fillStyle=`hsl(${r*40},70%,${30+f*5}%)`;x.fillRect(f*64,r*64,64,64);}
      window.__game.textures.addCanvas('testsheet',c);
      const A=(row,frames,fps,loop)=>({row,frames,fps,loop});
      window.__SKIN.registerSpritePack('warrior',{key:'testsheet',frameW:64,frameH:64,originX:.5,originY:.9,scale:2.5,flipLeft:true,
        anims:{idle:A(0,6,8,true),run:A(1,8,12,true),basic:A(2,6,14,false),heavy:A(3,6,10,false),cast:A(4,6,8,false),guard:A(5,4,8,true),hurt:A(6,4,10,false),death:A(7,6,8,false),victory:A(8,6,8,true)}});
      window.__SKIN.skinMode.kind='sprites';
      return window.__SKIN.hasSpritePack('warrior');}""")
    check("paquete de sprites registrado", ok)
    pg.evaluate("window.__game.scene.getScenes(true).forEach(s=>s.scene.start('fight',{player:'warrior',rival:'mage',difficulty:'easy',mode:'training',ranked:false}))")
    check("el combate arranca con skin de sprites", until(pg, "(()=>{const f=window.__game.scene.getScene('fight');return !!(f&&f.views&&f.views[0]&&f.views[0].debug)})()"))
    check("el rival usa skin procedural (sin paquete)", pg.evaluate("(()=>{const f=window.__game.scene.getScene('fight');return !f.views[1].debug})()"))
    check("empieza la cuenta atrás y luego el combate", until(pg, "window.__arena && window.__arena.match.state==='fighting'", 20000))
    A = lambda: pg.evaluate("window.__arena.views[0].debug.anim")
    pg.wait_for_timeout(300)
    check("en reposo: idle", A()=='idle', A())
    pg.keyboard.down("ArrowRight"); pg.wait_for_timeout(500)
    check("al moverse: run", A()=='run', A())
    pg.keyboard.up("ArrowRight"); pg.keyboard.down("KeyA"); pg.wait_for_timeout(200)
    seen = set()
    for _ in range(12):
        seen.add(A()); pg.wait_for_timeout(60)
    pg.keyboard.up("KeyA")
    check("al atacar: basic", 'basic' in seen, str(seen))
    fr = pg.evaluate("window.__arena.views[0].debug.frame")
    check("el cuadro está dentro del rango de la animación", 0 <= fr < 8, str(fr))
    flip = pg.evaluate("window.__arena.views[0].spr.flipX")
    pg.keyboard.down("ArrowLeft")
    for _ in range(10):
        pg.wait_for_timeout(150)
        if pg.evaluate("window.__arena.views[0].spr.flipX"): break
    print("   dbg", pg.evaluate("(()=>{const a=window.__arena;const f=a.match.fighters[0];return [a.match.state,Math.round(f.x),f.face.toFixed(2),a.views[0].face,a.views[0].debug.anim]})()"))
    pg.keyboard.up("ArrowLeft")
    flip2 = pg.evaluate("window.__arena.views[0].spr.flipX")
    check("al girar a la izquierda se espeja", (not flip) and flip2, f"{flip}->{flip2}")
    # volver al procedural en caliente
    pg.evaluate("window.__SKIN.skinMode.kind='procedural'")
    pg.evaluate("window.__game.scene.getScenes(true).forEach(s=>s.scene.restart({player:'warrior',rival:'mage',difficulty:'easy',mode:'training',ranked:false}))")
    until(pg, "window.__arena && window.__arena.match && window.__arena.views.length===2", 20000)
    check("con skin 'procedural' no se usan sprites", pg.evaluate("!window.__arena.views[0].debug"))
    check("sin errores de consola", not logs, str(logs[:3]))
    b.close()
print(f"\n{sum(res)}/{len(res)} comprobaciones correctas")
sys.exit(0 if all(res) else 1)
