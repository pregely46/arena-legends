"""Medición de fluidez del modo online en navegador (v0.8.4): dos clientes Chromium (uno «escritorio», otro «iPhone» emulado: táctil, 844×390,
DPR 3, CPU ×4 más lenta) contra el servidor real de desarrollo pasando por un proxy con latencia/jitter.
Mide FPS, tiempo de cuadro y coste de JS por cuadro (lógica y render), más las métricas de red de src/net/metrics.ts.
OJO: sin GPU (renderizado por software SwiftShader) los tiempos de DIBUJADO no representan un iPhone; sirven para comparar antes/después.
Uso: npm run build && npm run build:server && python3 -I tests/browser/netperf.py [segundos=20] [msIda=110] [jitter=25] [cpuX=4]"""
import os, sys, subprocess, time, json, urllib.request
from playwright.sync_api import sync_playwright

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..')
PATH = os.path.join(ROOT, 'dist', 'index.html')
SECS = int(sys.argv[1]) if len(sys.argv) > 1 else 20
ONE = sys.argv[2] if len(sys.argv) > 2 else '110'
JIT = sys.argv[3] if len(sys.argv) > 3 else '25'
CPU = float(sys.argv[4]) if len(sys.argv) > 4 else 4
PORT, PPORT = 8795, 8796
ON = "window.__ONLINE"; FIGHT = "window.__game.scene.getScene('fight')"
ARGS = ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist", "--enable-webgl", "--no-sandbox", "--autoplay-policy=no-user-gesture-required"]
def until(pg, js, timeout=30000, step=100):
    w = 0
    while w < timeout:
        try:
            if pg.evaluate(js): return True
        except Exception: pass
        pg.wait_for_timeout(step); w += step
    return False
def url(profile): return f"file://{os.path.abspath(PATH)}?profile={profile}&debug=1&server=ws://127.0.0.1:{PPORT}"

env = dict(os.environ, PORT=str(PORT), NODE_ENV='development', LOG_LEVEL='silent', GUEST_COSMETICS='any', ARENA_NO_AUTOSTART='')
srv = subprocess.Popen(['node', os.path.join(ROOT, 'server', 'dist', 'index.cjs')], env=env, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
prx = subprocess.Popen(['npx', 'tsx', os.path.join(ROOT, 'tests', 'helpers', 'latproxy_cli.ts'), str(PPORT), f'ws://127.0.0.1:{PORT}', ONE, JIT], cwd=ROOT, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
out = {}
try:
    for _ in range(80):
        try: json.load(urllib.request.urlopen(f'http://127.0.0.1:{PORT}/health', timeout=1)); break
        except Exception: time.sleep(0.25)
    time.sleep(3)
    with sync_playwright() as p:
        br = p.chromium.launch(executable_path="/usr/bin/google-chrome", args=ARGS)
        def newpage(profile, mobile):
            ctx = br.new_context(viewport={"width": 844, "height": 390} if mobile else {"width": 1280, "height": 720}, device_scale_factor=3 if mobile else 1, is_mobile=mobile, has_touch=mobile, locale="es-AR")
            pg = ctx.new_page(); pg.goto(url(profile))
            until(pg, "!!window.__game && window.__game.scene.getScenes(true).length>0 && window.__game.scene.getScenes(true)[0].scene.key==='menu'", 40000)
            if mobile and CPU > 1: ctx.new_cdp_session(pg).send('Emulation.setCPUThrottlingRate', {'rate': CPU})
            return pg
        D = newpage('perfD', False); M = newpage('perfM', True)
        for pg in (D, M): pg.evaluate("window.__game.scene.getScenes(true)[0].scene.start('online')")
        assert until(D, ON + ".link==='open'", 30000) and until(M, ON + ".link==='open'", 30000), 'sin conexión'
        D.evaluate(ON + ".createRoom('warrior')"); until(D, ON + ".room && " + ON + ".room.code")
        code = D.evaluate(ON + ".room.code"); M.evaluate(f"{ON}.joinRoom('{code}','warrior')")
        until(M, ON + ".room && " + ON + ".room.players.length===2")
        D.evaluate(ON + ".setRoom({ready:true})"); M.evaluate(ON + ".setRoom({ready:true})")
        assert until(D, FIGHT + ".orun && " + FIGHT + ".match.state==='fighting'", 40000) and until(M, FIGHT + ".orun && " + FIGHT + ".match.state==='fighting'", 40000), 'no empezó'
        HOOK = """(()=>{const g=window.__game;const R={n:0,sum:0,max:0,fr:[],t0:0};let s=0;
          g.events.on('prestep',()=>{s=performance.now();});
          g.events.on('postrender',()=>{const d=performance.now()-s;R.n++;R.sum+=d;if(d>R.max)R.max=d;R.fr.push(performance.now());if(R.fr.length>4000)R.fr.shift();});
          window.__R=R;})()"""
        for pg in (D, M): pg.evaluate(HOOK); pg.evaluate("window.__netReport && 0"); pg.evaluate(FIGHT + ".orun.net.metrics.reset()")
        # entrada: ambos cambian de dirección cada ~0,6 s (teclado)
        keys = ['ArrowRight', 'ArrowDown', 'ArrowLeft', 'ArrowUp', 'd', 's', 'a', 'w']
        t0 = time.time(); i = 0; held = {D: None, M: None}
        while time.time() - t0 < SECS:
            for pg in (D, M):
                if held[pg]: pg.keyboard.up(held[pg])
                k = keys[(i * 3 + (0 if pg is D else 5)) % 4]; pg.keyboard.down(k); held[pg] = k
            i += 1; D.wait_for_timeout(600)
        for pg, name in ((D, 'escritorio'), (M, 'iphone_emulado_cpu_x%g' % CPU)):
            rep = pg.evaluate("window.__netReport()")
            r = pg.evaluate("(()=>{const R=window.__R;const f=R.fr;let iv=[];for(let i=1;i<f.length;i++)iv.push(f[i]-f[i-1]);iv.sort((a,b)=>a-b);const q=p=>iv.length?iv[Math.min(iv.length-1,Math.floor(iv.length*p))]:0;return {cuadros:R.n,fps:f.length>1?Math.round(1000*(f.length-1)/(f[f.length-1]-f[0])*10)/10:0,intervaloP50:Math.round(q(.5)*10)/10,intervaloP95:Math.round(q(.95)*10)/10,intervaloP99:Math.round(q(.99)*10)/10,intervaloMax:Math.round(Math.max(0,...iv)*10)/10,jsPorCuadroMedio:Math.round(R.sum/Math.max(1,R.n)*100)/100,jsPorCuadroMax:Math.round(R.max*10)/10}})()")
            out[name] = {'dibujado': r, 'red': rep}
        br.close()
finally:
    srv.terminate(); prx.terminate()
print(json.dumps(out, indent=1, ensure_ascii=False))
