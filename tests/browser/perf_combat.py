"""Rendimiento del COMBATE por arena y calidad (v0.10): FPS de rAF, coste de CPU de update/render, memoria JS y de texturas (estimada), tiempo de carga.
Headless usa render por SOFTWARE (sin GPU): los números sólo sirven para COMPARAR antes/después en la misma máquina, no son FPS de un teléfono.
Uso: python3 -I tests/browser/perf_combat.py <salida.json> [ruta/index.html] [segundos=8]"""
import os, sys, json, time
from playwright.sync_api import sync_playwright
OUT = sys.argv[1]
PATH = sys.argv[2] if len(sys.argv) > 2 else os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'dist', 'index.html')
SECS = int(sys.argv[3]) if len(sys.argv) > 3 else 8
ARGS = ["--use-angle=swiftshader","--enable-unsafe-swiftshader","--ignore-gpu-blocklist","--enable-webgl","--no-sandbox","--autoplay-policy=no-user-gesture-required"]
BENCH = """async(secs)=>{
  const s=window.__arena, g=window.__game, R=g.renderer, orig=s.update.bind(s), origR=R.render.bind(R); const t=[], rt=[]; let raf=0, run=true;
  s.sys.sceneUpdate=(a,b)=>{const t0=performance.now(); orig(a,b); t.push(performance.now()-t0);};
  R.render=(...a)=>{const t0=performance.now(); origR(...a); rt.push(performance.now()-t0);};
  const tick=()=>{ if(run){ raf++; requestAnimationFrame(tick);} }; requestAnimationFrame(tick);
  const t0=performance.now(); await new Promise(r=>setTimeout(r,secs*1000)); run=false; const el=(performance.now()-t0)/1000;
  s.sys.sceneUpdate=orig; R.render=origR; t.sort((x,y)=>x-y); rt.sort((x,y)=>x-y);
  const mean=a=>a.reduce((x,y)=>x+y,0)/a.length, p95=a=>a[Math.floor(a.length*.95)];
  let texBytes=0, texN=0; const list=g.textures.list; for(const k of Object.keys(list)){ const tx=list[k]; if(k==='__DEFAULT'||k==='__MISSING'||k==='__WHITE') continue; texN++; const im=tx.source&&tx.source[0]; if(im&&im.width) texBytes+=im.width*im.height*4; }
  const kids=s.children.list.length;
  return {fps:raf/el, updMean:mean(t), updP95:p95(t), renderMean:mean(rt), renderP95:p95(rt), heapMB:(performance.memory?performance.memory.usedJSHeapSize/1048576:null), texN, texMB:texBytes/1048576, objects:kids}; }"""
res = {}
with sync_playwright() as p:
    b = p.chromium.launch(executable_path="/usr/bin/google-chrome", args=ARGS + ["--enable-precise-memory-info"])
    for arena in ('coliseum', 'ruins', 'sanctuary'):
        for q in ('high', 'low'):
            pg = b.new_context(viewport={"width": 1280, "height": 720}, locale="es-AR").new_page()
            # la calidad se fija en el almacenamiento ANTES de arrancar (el perfil de prueba usa la clave arenaLegends.test.<perfil>.settings.v1)
            pg.add_init_script("localStorage.setItem('arenaLegends.test.pf.settings.v1', JSON.stringify({quality:'%s'}))" % q)
            t0 = time.time()
            pg.goto("file://" + PATH + f"?profile=pf&scene=fight&p=mage&r=warrior&d=hard&arena={arena}&debug=1")
            pg.wait_for_function("()=>window.__arena&&window.__arena.match&&window.__arena.match.state==='fighting'", timeout=180000)
            load = time.time() - t0
            if pg.evaluate("window.__META.settings.quality") != q: print('AVISO: calidad no aplicada', q)
            pg.wait_for_timeout(1500)
            r = pg.evaluate(BENCH, SECS); r['loadSec'] = round(load, 2)
            res[f'{arena}/{q}'] = {k: (round(v, 2) if isinstance(v, float) else v) for k, v in r.items()}
            print(arena, q, json.dumps(res[f'{arena}/{q}']), flush=True)
            pg.context.close()
    b.close()
json.dump(res, open(OUT, 'w'), indent=1)
