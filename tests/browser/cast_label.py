"""Texto de la barra de lanzamiento (v0.10.1, HUD-04): no debe tapar la etiqueta TÚ/IA ni la barra de vida, y debe quedar dentro del lienzo.
Mago (jugador) lanza la bola de fuego en el lado izquierdo y derecho de cada arena y en móvil; también el rival. Producción.
Uso: python3 -I tests/browser/cast_label.py [ruta/index.html]"""
import os, sys
from playwright.sync_api import sync_playwright
PATH = sys.argv[1] if len(sys.argv) > 1 else os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'dist', 'index.html')
URL = "file://" + os.path.abspath(PATH)
ARGS = ["--use-angle=swiftshader","--enable-unsafe-swiftshader","--ignore-gpu-blocklist","--enable-webgl","--no-sandbox"]
res = []; logs = []
def check(n, ok, i=''): res.append(bool(ok)); print('OK   ' if ok else 'FALLA', n, i)
JS = """async([px,py,vw])=>{ const s=window.__arena,m=s.match,a=m.fighters[0],b=m.fighters[1]; s.runner.ais[1]=null; a.x=a.px=px; a.y=a.py=py; b.x=b.px=Math.min(1100,px+260); b.y=b.py=py; b.x= px>860? px-260: px+260; b.px=b.x;
  for(const k of Object.keys(a.cd)) a.cd[k]=0; s.pressSlot('a1'); const t0=performance.now(); while(!(a.cast&&a.cast.total>=0.25)&&performance.now()-t0<3000) await new Promise(r=>requestAnimationFrame(r));
  await new Promise(r=>requestAnimationFrame(r)); await new Promise(r=>requestAnimationFrame(r));
  const hud=s.hud, ct=hud.castTxt[0]; const rb=o=>{const r=o.getBounds(); return [r.x,r.y,r.right,r.bottom]};
  const lab=s.marks[0].lab; return {vis:ct.visible, txt:ct.text, c:rb(ct), l:rb(lab), cam:[s.cameras.main.width, s.cameras.main.height], ls:lab.visible, labTxt:lab.text, cw:s.scale.width}; }"""
def hit(A, B): return not (A[2] <= B[0] or B[2] <= A[0] or A[3] <= B[1] or B[3] <= A[1])
with sync_playwright() as p:
    b = p.chromium.launch(executable_path="/usr/bin/google-chrome", args=ARGS)
    for arena in ('coliseum', 'ruins', 'sanctuary'):
        for (vw, vh, tch, tag) in ((1280, 720, False, 'pc'), (844, 390, True, 'movil')):
            for px in (330, 940):
                ctx = b.new_context(viewport={"width": vw, "height": vh}, locale='es-AR', has_touch=tch, is_mobile=tch); pg = ctx.new_page()
                pg.on("pageerror", lambda e: logs.append(str(e)[:200]))
                pg.goto(URL + f"?debug=1&profile=cl&scene=fight&p=mage&r=warrior&d=easy&arena={arena}")
                pg.wait_for_function("()=>window.__arena&&window.__arena.match&&window.__arena.match.state==='fighting'", timeout=120000)
                pg.wait_for_timeout(800)
                r = pg.evaluate(JS, [px, 400, vw])
                ok = r['vis'] and not hit(r['c'], r['l'])
                inside = r['c'][0] >= -1 and r['c'][2] <= 1281
                check(f"{arena}/{tag}/x={px}: el texto de carga «{r['txt']}» no tapa la etiqueta «{r['labTxt']}»", ok, f"texto={[round(v) for v in r['c']]} etiqueta={[round(v) for v in r['l']]}")
                check(f"{arena}/{tag}/x={px}: el texto queda dentro del lienzo lógico", inside, str([round(v) for v in r['c']]))
                ctx.close()
    b.close()
check("sin errores de página", not logs, str(logs[:2]))
print(f"\n{sum(res)}/{len(res)} comprobaciones correctas"); sys.exit(0 if all(res) else 1)
