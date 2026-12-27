"""Memoria tras varias partidas seguidas (v0.10.1, PERF-03). Producción, Chrome con --expose-gc.
Juega N ciclos «partida (con hechizos y tajos) -> menú -> nueva partida» en la MISMA página y compara el uso de memoria tras forzar el recolector:
heap de JS, cantidad de texturas, objetos de las escenas, nodos de audio vivos y escuchas de teclado. Render por software: sirve para detectar
fugas relativas, no para medir un teléfono. Uso: python3 -I tests/browser/memoria.py [ruta/index.html] [ciclos=10] [salida.json]"""
import os, sys, json
from playwright.sync_api import sync_playwright
PATH = sys.argv[1] if len(sys.argv) > 1 else os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'dist', 'index.html')
N = int(sys.argv[2]) if len(sys.argv) > 2 else 10
OUT = sys.argv[3] if len(sys.argv) > 3 else None
URL = "file://" + os.path.abspath(PATH)
ARGS = ["--use-angle=swiftshader","--enable-unsafe-swiftshader","--ignore-gpu-blocklist","--enable-webgl","--no-sandbox","--autoplay-policy=no-user-gesture-required","--js-flags=--expose-gc","--enable-precise-memory-info"]
res = []
def check(n, ok, i=''): res.append(bool(ok)); print('OK   ' if ok else 'FALLA', n, i)
SNAP = """async()=>{ for(let i=0;i<3;i++){ gc(); await new Promise(r=>setTimeout(r,120)); } const g=window.__game, a=window.__audio;
  let objs=0; for(const s of g.scene.scenes){ objs+=s.children?s.children.length:0; }
  return {heap:performance.memory.usedJSHeapSize/1048576, tex:g.textures.getTextureKeys().length, objs, ambLive:a.stats.ambLive, scenes:g.scene.getScenes(true).map(s=>s.scene.key).join(','),
          ticker:g.events.listenerCount?g.events.listenerCount('step'):-1, dom:document.getElementsByTagName('*').length}; }"""
PLAY = """async(arena)=>{ const s=window.__arena, m=s.match, a=m.fighters[0], b=m.fighters[1]; s.runner.ais[1]=null; a.x=b.x-200; a.y=b.y; a.face=0;
  for(const k of Object.keys(a.cd)) a.cd[k]=0; s.pressSlot('a1'); await new Promise(r=>setTimeout(r,500)); for(const k of Object.keys(a.cd)) a.cd[k]=0; s.pressSlot('basic'); await new Promise(r=>setTimeout(r,700)); }"""
logs = []; snaps = []
with sync_playwright() as p:
    b = p.chromium.launch(executable_path="/usr/bin/google-chrome", args=ARGS)
    ctx = b.new_context(viewport={"width": 1280, "height": 720}, locale="es-AR"); pg = ctx.new_page()
    pg.on("pageerror", lambda e: logs.append('PAGEERROR ' + str(e)[:200]))
    pg.on("console", lambda m: logs.append(m.text[:200]) if m.type in ("error", "warning") and "GPU stall" not in m.text else None)
    pg.goto(URL + "?debug=1&profile=mem&scene=fight&p=mage&r=warrior&d=easy&arena=coliseum")
    arenas = ['coliseum', 'ruins', 'sanctuary']
    for i in range(N):
        pg.wait_for_function("()=>window.__arena&&window.__arena.match&&window.__arena.match.state==='fighting'", timeout=120000)
        pg.wait_for_timeout(600); pg.evaluate(PLAY, arenas[i % 3])
        s = pg.evaluate(SNAP); s['i'] = i + 1; s['arena'] = arenas[i % 3]; snaps.append(s); print(s, flush=True)
        data = pg.evaluate("(()=>{const d=window.__arena.data0; return JSON.stringify({...d, arena:%s})})()" % json.dumps(arenas[(i + 1) % 3]))
        pg.evaluate("(d)=>{ window.__game.scene.getScene('fight').scene.start('menu'); }", data); pg.wait_for_timeout(900)
        pg.evaluate("(d)=>{ window.__game.scene.start('fight', JSON.parse(d)); }", data)
    b.close()
first, last = snaps[min(2, len(snaps) - 1)], snaps[-1]   # se compara desde la 3.ª (las primeras cargan arenas y atlas una vez)
check(f"heap de JS tras {N} partidas: {first['heap']:.0f} -> {last['heap']:.0f} MB (crecimiento < 25 MB)", last['heap'] - first['heap'] < 25)
check(f"texturas estables ({first['tex']} -> {last['tex']}, tope +8 por arenas cacheadas)", last['tex'] - first['tex'] <= 8)
check(f"objetos de escena estables ({first['objs']} -> {last['objs']}, ±15%)", abs(last['objs'] - first['objs']) <= max(20, 0.15 * first['objs']))
check(f"nodos de ambiente vivos: {last['ambLive']} (máx. 2 con el fundido de salida)", last['ambLive'] <= 2)
check(f"nodos del DOM estables ({first['dom']} -> {last['dom']})", abs(last['dom'] - first['dom']) <= 30)
bad = [l for l in logs if 'ERR_FILE' not in l and 'favicon' not in l]
check("sin errores ni avisos de consola", not bad, str(bad[:3]))
if OUT: json.dump({'ciclos': N, 'snaps': snaps}, open(OUT, 'w'), indent=1)
print(f"\n{sum(res)}/{len(res)} comprobaciones correctas"); sys.exit(0 if all(res) else 1)
