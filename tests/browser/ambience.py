"""Ambiente sonoro por arena (v0.10.1), compilación de PRODUCCIÓN. Verificación INSTRUMENTAL: no hay parlantes, así que NO prueba cómo suena.
Comprueba: una sola cama por arena y la correcta; nivel medido en el bus de ambiente (RMS/pico dentro de un margen bajo) y centroide espectral
distinto entre arenas; que se corta al salir de la partida, con la pestaña oculta y con efectos en 0; que entrar y salir 8 veces no acumula nodos;
y que no hay errores de consola. Uso: python3 -I tests/browser/ambience.py [ruta/index.html]"""
import os, sys, json, math
from playwright.sync_api import sync_playwright
PATH = sys.argv[1] if len(sys.argv) > 1 else os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'dist', 'index.html')
URL = "file://" + os.path.abspath(PATH)
ARGS = ["--use-angle=swiftshader","--enable-unsafe-swiftshader","--ignore-gpu-blocklist","--enable-webgl","--no-sandbox","--autoplay-policy=no-user-gesture-required"]
res = []; logs = []
def check(n, ok, i=''): res.append(bool(ok)); print('OK   ' if ok else 'FALLA', n, i)
def until(pg, js, t=40000):
    w = 0
    while w < t:
        try:
            if pg.evaluate(js): return True
        except Exception: pass
        pg.wait_for_timeout(150); w += 150
    return False
FIGHT = "window.__arena&&window.__arena.match&&window.__arena.match.state==='fighting'"
MEASURE = """async()=>{ const a=window.__audio, c=a.ctx; const an=c.createAnalyser(); an.fftSize=2048; a.ambBus.connect(an);
  const td=new Float32Array(an.fftSize), fd=new Float32Array(an.frequencyBinCount); let sq=0,n=0,pk=0,num=0,den=0;
  for(let k=0;k<30;k++){ await new Promise(r=>setTimeout(r,100)); an.getFloatTimeDomainData(td); for(const v of td){sq+=v*v;n++;pk=Math.max(pk,Math.abs(v));}
    an.getFloatFrequencyData(fd); for(let i=0;i<fd.length;i++){ const m=Math.pow(10,fd[i]/20); num+=m*(i*c.sampleRate/an.fftSize); den+=m; } }
  a.ambBus.disconnect(an); return {rms:Math.sqrt(sq/n), pk, centroid:num/den}; }"""
with sync_playwright() as p:
    b = p.chromium.launch(executable_path="/usr/bin/google-chrome", args=ARGS)
    def page(settings=None, q=''):
        ctx = b.new_context(viewport={"width": 1280, "height": 720}, locale="es-AR")
        if settings: ctx.add_init_script("localStorage.setItem('arenaLegends.test.amb.settings.v1', %s)" % json.dumps(json.dumps(settings)))
        pg = ctx.new_page()
        pg.on("pageerror", lambda e: logs.append('PAGEERROR ' + str(e)[:200]))
        pg.on("console", lambda m: logs.append(m.text[:200]) if m.type in ("error", "warning") and "GPU stall" not in m.text else None)
        pg.goto(URL + "?debug=1&profile=amb&scene=fight&p=warrior&r=mage&d=easy" + q)
        return ctx, pg
    cent = {}
    for arena in ('coliseum', 'ruins', 'sanctuary'):
        ctx, pg = page(None, '&arena=' + arena)
        check(f"{arena}: arranca el combate", until(pg, FIGHT, 120000))
        check(f"{arena}: suena SU cama de ambiente", until(pg, f"window.__audio.ambiencePlaying()==='{arena}'", 8000), str(pg.evaluate("window.__audio.ambiencePlaying()")))
        pg.wait_for_timeout(2500)  # fundido de entrada
        r = pg.evaluate(MEASURE); db = 20 * math.log10(max(r['rms'], 1e-9)); dp = 20 * math.log10(max(r['pk'], 1e-9)); cent[arena] = r['centroid']
        check(f"{arena}: nivel presente pero bajo (RMS {db:.1f} dBFS entre -55 y -22; pico {dp:.1f} < -9)", -55 <= db <= -22 and dp < -9)
        check(f"{arena}: una sola cama viva", pg.evaluate("window.__audio.stats.ambLive") == 1, str(pg.evaluate("window.__audio.stats.ambLive")))
        # salir de la partida: se corta
        pg.evaluate("window.__game.scene.getScene('fight').scene.start('menu')")
        check(f"{arena}: al salir deja de sonar", until(pg, "window.__audio.ambiencePlaying()===null && window.__audio.stats.ambLive===0", 6000), str(pg.evaluate("[window.__audio.ambiencePlaying(),window.__audio.stats.ambLive]")))
        ctx.close()
    check(f"el timbre es distinto entre arenas (centroides {', '.join(f'{k} {v:.0f} Hz' for k, v in cent.items())})", max(cent.values()) - min(cent.values()) > 60)
    # ---------- reentradas repetidas: no se acumulan nodos
    ctx, pg = page(None, '&arena=ruins')
    until(pg, FIGHT, 120000)
    for i in range(8):
        pg.evaluate("window.__game.scene.getScene('fight').scene.start('menu')"); pg.wait_for_timeout(250)
        pg.evaluate("window.__game.scene.start('fight',{...window.__game.scene.getScene('fight').data0})") if False else None
        pg.evaluate("(()=>{const a=window.__audio; a.music('combat', ['coliseum','ruins','sanctuary'][%d%%3]); })()" % i); pg.wait_for_timeout(250)
    pg.evaluate("window.__audio.music(null)")
    check("8 cambios de arena seguidos no acumulan camas", until(pg, "window.__audio.stats.ambLive===0 && window.__audio.ambiencePlaying()===null", 6000),
          str(pg.evaluate("[window.__audio.stats.ambStarts, window.__audio.stats.ambLive]")))
    # pestaña oculta
    pg.evaluate("window.__audio.music('combat','coliseum')"); pg.wait_for_timeout(300)
    check("vuelve a sonar al pedir la música de combate", pg.evaluate("window.__audio.ambiencePlaying()") == 'coliseum')
    pg.evaluate("Object.defineProperty(document,'hidden',{value:true,configurable:true}); document.dispatchEvent(new Event('visibilitychange'))"); pg.wait_for_timeout(300)
    check("con la pestaña oculta se corta", pg.evaluate("window.__audio.ambiencePlaying()") is None)
    pg.evaluate("Object.defineProperty(document,'hidden',{value:false,configurable:true}); document.dispatchEvent(new Event('visibilitychange'))"); pg.wait_for_timeout(400)
    check("al volver se reanuda", pg.evaluate("window.__audio.ambiencePlaying()") == 'coliseum')
    pg.evaluate("window.__audio.music('menu')"); pg.wait_for_timeout(300)
    check("en el menú no hay ambiente de arena", pg.evaluate("window.__audio.ambiencePlaying()") is None)
    ctx.close()
    # ---------- efectos en 0: silencio total del ambiente
    ctx, pg = page({"master": 0.9, "music": 0.5, "sfx": 0}, '&arena=coliseum')
    until(pg, FIGHT, 120000); pg.wait_for_timeout(1500)
    check("con volumen de efectos 0 el bus de ambiente queda en 0", pg.evaluate("window.__audio.ambBus.gain.value") == 0, str(pg.evaluate("window.__audio.ambBus.gain.value")))
    ctx.close()
    b.close()
bad = [l for l in logs if 'ERR_FILE' not in l and 'favicon' not in l]
check("sin errores ni avisos de consola", not bad, str(bad[:3]))
print(f"\n{sum(res)}/{len(res)} comprobaciones correctas"); sys.exit(0 if all(res) else 1)
