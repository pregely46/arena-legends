"""Medición comparable de rendimiento (Chrome headless con WebGL por software: SIN GPU ni celular real; sirve para comparar versiones, no para afirmar FPS).
Uso: python3 -I tools/capture/perf.py <index.html> [rondas]
Mide: carga hasta el menú, heap JS en el menú y en combate, CPU de update() y de render() por cuadro en un combate difícil."""
import sys, json, statistics, time
from playwright.sync_api import sync_playwright
PATH = sys.argv[1]; N = int(sys.argv[2]) if len(sys.argv) > 2 else 3
ARGS = ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist", "--enable-webgl", "--no-sandbox", "--enable-precise-memory-info", "--autoplay-policy=no-user-gesture-required"]
SC = "(()=>{const s=window.__game.scene.getScenes(true);return s.length?s[0].scene.key:null})()"
def until(pg, js, t=60000):
    w = 0
    while w < t:
        try:
            if pg.evaluate(js): return True
        except Exception: pass
        pg.wait_for_timeout(100); w += 100
    return False
out = []
with sync_playwright() as p:
    for i in range(N):
        b = p.chromium.launch(executable_path="/usr/bin/google-chrome", args=ARGS)
        pg = b.new_context(viewport={"width": 1280, "height": 720}, locale="es-AR").new_page()
        t0 = time.time(); pg.goto("file://" + PATH + f"?debug=1&profile=perf{i}"); until(pg, SC + "==='menu'"); load = time.time() - t0
        pg.wait_for_timeout(1500)
        heap_menu = pg.evaluate("performance.memory.usedJSHeapSize") / 1e6
        pg.evaluate("window.__game.scene.getScenes(true).forEach(s=>s.scene.start('fight',{player:'warrior',rival:'mage',difficulty:'hard',mode:'duel',ranked:false}))")
        until(pg, "window.__game.scene.getScene('fight').match && window.__game.scene.getScene('fight').match.state==='fighting'")
        pg.wait_for_timeout(1500)
        pg.evaluate("""(()=>{const f=window.__game.scene.getScene('fight');const r=window.__game.renderer;window.__perf={u:0,r:0,nu:0,nr:0};
          const ou=f.sys.sceneUpdate;f.sys.sceneUpdate=function(...a){const t=performance.now();ou.apply(f,a);window.__perf.u+=performance.now()-t;window.__perf.nu++};
          const or=r.render.bind(r);r.render=function(...a){const t=performance.now();or(...a);window.__perf.r+=performance.now()-t;window.__perf.nr++}})()""")
        pg.wait_for_timeout(8000)
        m = pg.evaluate("window.__perf"); heap_fight = pg.evaluate("performance.memory.usedJSHeapSize") / 1e6
        out.append({"load_s": load, "heap_menu_mb": heap_menu, "heap_fight_mb": heap_fight, "update_ms": m['u'] / max(1, m['nu']), "render_ms": m['r'] / max(1, m['nr']), "frames": m['nu']})
        b.close()
med = lambda k: statistics.median(o[k] for o in out)
print(json.dumps({"rounds": N, "load_s": round(med('load_s'), 2), "heap_menu_mb": round(med('heap_menu_mb'), 1), "heap_fight_mb": round(med('heap_fight_mb'), 1), "update_ms": round(med('update_ms'), 2), "render_ms": round(med('render_ms'), 2), "frames_sampled": int(med('frames'))}))
