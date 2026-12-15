"""Mide el coste de CPU (JavaScript) por fotograma del bucle de combate en Chrome headless.
OJO: no mide FPS reales (headless usa render por software, sin GPU); sólo sirve para ver el coste de la lógica + dibujo en CPU.
Uso: python3 -I tests/browser/perf.py [ruta/index.html]"""
import os, sys, json
from playwright.sync_api import sync_playwright
PATH = sys.argv[1] if len(sys.argv) > 1 else os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'dist', 'index.html')
ARGS = ["--use-angle=swiftshader","--enable-unsafe-swiftshader","--ignore-gpu-blocklist","--enable-webgl","--no-sandbox","--autoplay-policy=no-user-gesture-required"]
with sync_playwright() as p:
    b = p.chromium.launch(executable_path="/usr/bin/google-chrome", args=ARGS)
    pg = b.new_context(viewport={"width":1280,"height":720}, locale="es-AR").new_page()
    pg.goto("file://"+PATH+"?profile=t&scene=fight&p=warrior&r=mage&d=hard&debug=1")
    pg.wait_for_function("()=>window.__arena&&window.__arena.match.state==='fighting'", timeout=60000)
    r = pg.evaluate("""async()=>{
      const s=window.__arena, orig=s.update.bind(s); const t=[]; let n=0;
      const R=window.__game.renderer, origR=R.render.bind(R); const rt=[];
      s.sys.sceneUpdate=(a,b)=>{const t0=performance.now(); orig(a,b); t.push(performance.now()-t0);};
      R.render=(...a)=>{const t0=performance.now(); origR(...a); rt.push(performance.now()-t0);};
      await new Promise(r=>setTimeout(r,12000));
      s.sys.sceneUpdate=orig; R.render=origR; t.sort((x,y)=>x-y); rt.sort((x,y)=>x-y);
      const rs=rt.reduce((a,b)=>a+b,0);
      const sum=t.reduce((a,b)=>a+b,0);
      return {frames:t.length, updMean:sum/t.length, updP95:t[Math.floor(t.length*.95)], updMax:t[t.length-1], renderCpuMean:rs/rt.length, renderCpuP95:rt[Math.floor(rt.length*.95)]};
    }""")
    print(json.dumps({k:(round(v,2) if isinstance(v,float) else v) for k,v in r.items()}))
    b.close()
