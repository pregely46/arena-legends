"""Perfil de CPU (JavaScript) de un combate en Chromium con la CPU frenada ×N (proxy de un móvil; NO es un iPhone y sin GPU el dibujado es por software).
Mide el coste de JS por cuadro (lógica + comandos de dibujo de Phaser), la tasa de memoria asignada y las funciones que más tiempo propio consumen.
Uso: node scripts/build.cjs --dev && python3 -I tests/browser/profile.py [cpuX=4] [segundos=12] [modo=duel|training] [particulas=1]
(con --dev se ven los nombres de las funciones; el coste total es parecido al build minificado)."""
import os, sys, json, collections
from playwright.sync_api import sync_playwright
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..')
PATH = os.path.join(ROOT, 'dist', 'index.html')
CPU = float(sys.argv[1]) if len(sys.argv) > 1 else 4
SECS = int(sys.argv[2]) if len(sys.argv) > 2 else 12
MODE = sys.argv[3] if len(sys.argv) > 3 else 'duel'
ARGS = ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist", "--enable-webgl", "--no-sandbox", "--autoplay-policy=no-user-gesture-required", "--enable-precise-memory-info"]
def until(pg, js, timeout=30000, step=100):
    w = 0
    while w < timeout:
        try:
            if pg.evaluate(js): return True
        except Exception: pass
        pg.wait_for_timeout(step); w += step
    return False
with sync_playwright() as p:
    br = p.chromium.launch(executable_path="/usr/bin/google-chrome", args=ARGS)
    ctx = br.new_context(viewport={"width": 844, "height": 390}, device_scale_factor=3, is_mobile=True, has_touch=True, locale="es-AR")
    pg = ctx.new_page(); pg.goto(f"file://{os.path.abspath(PATH)}?profile=prof&debug=1")
    until(pg, "!!window.__game && window.__game.scene.getScenes(true).length>0 && window.__game.scene.getScenes(true)[0].scene.key==='menu'", 40000)
    pg.evaluate(f"window.__game.scene.getScenes(true)[0].scene.start('fight',{{player:'warrior',rival:'mage',difficulty:'hard',mode:'{MODE}',ranked:false,arena:'coliseum'}})")
    assert until(pg, "(()=>{const s=window.__game.scene.getScene('fight');return s&&s.match&&s.match.state==='fighting'})()", 60000), 'no empezó el combate'
    cdp = ctx.new_cdp_session(pg)
    if CPU > 1: cdp.send('Emulation.setCPUThrottlingRate', {'rate': CPU})
    pg.evaluate("""(()=>{const g=window.__game;const R={n:0,sum:0,max:0,t:[],mem0:performance.memory.usedJSHeapSize,gc:0,lastMem:performance.memory.usedJSHeapSize,alloc:0};let s=0;
      g.events.on('prestep',()=>{s=performance.now();});
      g.events.on('postrender',()=>{const d=performance.now()-s;R.n++;R.sum+=d;if(d>R.max)R.max=d;R.t.push(d);const m=performance.memory.usedJSHeapSize;if(m<R.lastMem)R.gc++;else R.alloc+=m-R.lastMem;R.lastMem=m;});
      window.__R=R;})()""")
    cdp.send('HeapProfiler.enable'); cdp.send('HeapProfiler.startSampling', {'samplingInterval': 4096, 'includeObjectsCollectedByMajorGC': True, 'includeObjectsCollectedByMinorGC': True})
    cdp.send('Profiler.enable'); cdp.send('Profiler.setSamplingInterval', {'interval': 500}); cdp.send('Profiler.start')
    import time; t0 = time.time(); keys = ['d', 's', 'a', 'w']; i = 0; held = None
    while time.time() - t0 < SECS:
        if held: pg.keyboard.up(held)
        held = keys[i % 4]; pg.keyboard.down(held); i += 1
        pg.keyboard.press('j') if i % 2 else pg.keyboard.press('1')
        pg.wait_for_timeout(500)
    prof = cdp.send('Profiler.stop')['profile']
    heap = cdp.send('HeapProfiler.stopSampling')['profile']['head']
    r = pg.evaluate("(()=>{const R=window.__R;const t=[...R.t].sort((a,b)=>a-b);const q=p=>t[Math.min(t.length-1,Math.floor(t.length*p))]||0;return {cuadros:R.n,jsMedio:R.sum/Math.max(1,R.n),jsP50:q(.5),jsP95:q(.95),jsMax:R.max,gcs:R.gc,asignadoKBporCuadro:R.alloc/Math.max(1,R.n)/1024}})()")
    # tiempo propio por función
    nodes = {n['id']: n for n in prof['nodes']}; self_us = collections.Counter(); total = 0
    for sid, dt in zip(prof['samples'], prof['timeDeltas']):
        n = nodes[sid]; cf = n['callFrame']; key = f"{cf['functionName'] or '(anónima)'} {os.path.basename(cf['url']) or ''}:{cf['lineNumber']}"
        self_us[key] += dt; total += dt
    top = [(k, round(v / 1000, 1), round(100 * v / max(1, total), 1)) for k, v in self_us.most_common(22)]
    # asignaciones por función (muestreo del heap; incluye objetos ya recolectados)
    alloc = collections.Counter()
    chains = collections.Counter()
    def walk(n, st=()):
        cf = n['callFrame']; nm = f"{cf['functionName'] or '(anónima)'}:{cf['lineNumber']}"
        alloc[f"{cf['functionName'] or '(anónima)'} {os.path.basename(cf['url']) or ''}:{cf['lineNumber']}"] += n.get('selfSize', 0)
        st = (st + (nm,))[-7:]
        if n.get('selfSize'): chains[' < '.join(reversed(st))] += n['selfSize']
        for c in n.get('children', []): walk(c, st)
    walk(heap); tot = sum(alloc.values()) or 1
    print('CADENAS', json.dumps([(k, round(v / 1024)) for k, v in chains.most_common(8)], indent=1, ensure_ascii=False), file=sys.stderr)
    topA = [(k, round(v / 1024), round(100 * v / tot, 1)) for k, v in alloc.most_common(14)]
    print(json.dumps({'cpuX': CPU, 'segundos': SECS, 'modo': MODE, 'cuadros': r, 'topTiempoPropio_ms_pct': top, 'topAsignacion_KB_pct': topA}, indent=1, ensure_ascii=False))
    br.close()
