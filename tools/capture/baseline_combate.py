"""Línea base reproducible de combate (v0.10.1): MISMA escena para el «antes» y el «después».
Uso: python3 -I tools/capture/baseline_combate.py <file:///ruta/index.html> <carpeta_salida> <etiqueta> [arena1,arena2]
Por arena y tamaño: reposo (Guerrero vs Mago, ambos quietos), hechizo del Mago en vuelo y tajo del Guerrero, congelados en
el tick N de la simulación (no por tiempo real) con game.loop.sleep(). Render por software (SwiftShader): no son FPS ni
apariencia de GPU real. La IA del rival queda desactivada y los luchadores en posiciones fijas."""
import os, sys, json
from playwright.sync_api import sync_playwright
URL, OUT, LABEL = sys.argv[1], sys.argv[2], sys.argv[3]
ARENAS = (sys.argv[4] if len(sys.argv) > 4 else 'coliseum,ruins,sanctuary').split(',')
os.makedirs(OUT, exist_ok=True)
ARGS = ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist", "--enable-webgl", "--no-sandbox"]
SIZES = [("pc", 1280, 720, False), ("movil", 844, 390, True), ("ancho", 1720, 720, False)]
# (nombre, clase jugador, rival, slot o None, ticks a esperar tras pulsar, separación)
SCEN = [("reposo", "warrior", "mage", None, 0, 300), ("hechizo", "mage", "warrior", "a1", 26, 360), ("tajo", "warrior", "mage", "a1", 9, 150)]
JS = """async([slot,ticks,dx])=>{
  const s=window.__arena,g=window.__game,m=s.match,a=m.fighters[0],b=m.fighters[1];
  s.runner.ais[1]=null; a.locked=true; b.locked=true; a.locked=false;
  b.x=b.px=860; b.y=b.py=380; a.x=a.px=860-dx; a.y=a.py=380; a.face=0; b.face=4;
  for(const k of Object.keys(a.cd)) a.cd[k]=0;
  const t0=m.tick; if(slot) s.pressSlot(slot);
  const t1=performance.now();
  while(m.tick<t0+ticks && performance.now()-t1<8000) await new Promise(r=>requestAnimationFrame(r));
  await new Promise(r=>requestAnimationFrame(r)); await new Promise(r=>requestAnimationFrame(r));
  g.loop.sleep(); return m.tick-t0; }"""
info = {}
with sync_playwright() as p:
    br = p.chromium.launch(executable_path="/usr/bin/google-chrome", args=ARGS)
    info["navegador"] = br.version
    for arena in ARENAS:
        for sz, w, h, tch in SIZES:
            for name, pc, rv, slot, ticks, dx in SCEN:
                ctx = br.new_context(viewport={"width": w, "height": h}, locale='es-AR', has_touch=tch, is_mobile=tch)
                pg = ctx.new_page(); logs = []
                pg.on("pageerror", lambda e: logs.append(str(e)))
                pg.goto(URL + f"?profile=bl&scene=fight&p={pc}&r={rv}&d=easy&arena={arena}&debug=1")
                pg.wait_for_function("()=>window.__arena&&window.__arena.match&&window.__arena.match.state==='fighting'", timeout=120000)
                pg.wait_for_timeout(900)
                n = pg.evaluate(JS, [slot, ticks, dx]); pg.wait_for_timeout(200)
                f = os.path.join(OUT, f"{LABEL}_{arena}_{sz}_{name}.png"); pg.screenshot(path=f)
                print(arena, sz, name, 'ticks', n, logs[:2], flush=True); ctx.close()
    br.close()
json.dump(info, open(os.path.join(OUT, f"{LABEL}_info.json"), "w"))
