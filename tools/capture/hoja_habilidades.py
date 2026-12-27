"""Hoja de contacto de habilidades (v0.10.1): por arena, 6 luchadores x 6 habilidades (basic, a1..a4, ult), congeladas ~0,35 s tras pulsar, recorte alrededor del lanzador.
Sirve para revisar legibilidad/contraste de VFX sobre cada fondo. Uso: python3 -I tools/capture/hoja_habilidades.py <file:///…/index.html> <salida_prefijo> <arena> [ticks=20]"""
import sys, os
from playwright.sync_api import sync_playwright
from PIL import Image
URL, PRE, ARENA = sys.argv[1], sys.argv[2], sys.argv[3]; TICKS = int(sys.argv[4]) if len(sys.argv) > 4 else 20
ARGS = ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist", "--enable-webgl", "--no-sandbox"]
CL = ['warrior', 'mage', 'assassin', 'archer', 'barbarian', 'rogue']; SL = ['basic', 'a1', 'a2', 'a3', 'a4', 'ult']
W, H = 340, 230
JS = """async([slot,ticks])=>{ const s=window.__arena,g=window.__game,m=s.match,a=m.fighters[0],b=m.fighters[1]; g.loop.wake&&g.loop.wake();
  s.runner.ais[1]=null; b.hp=b.maxHp; a.hp=a.maxHp; b.x=b.px=700; b.y=b.py=380; a.x=a.px=470; a.y=a.py=380; a.face=0; b.face=4; a.stunT=0; a.rootT=0;
  for(const k of Object.keys(a.cd)) a.cd[k]=0; a.mana!==undefined&&(a.mana=99999);
  const t0=m.tick; s.pressSlot(slot); const t1=performance.now(); while(m.tick<t0+ticks && performance.now()-t1<5000) await new Promise(r=>requestAnimationFrame(r));
  await new Promise(r=>requestAnimationFrame(r)); await new Promise(r=>requestAnimationFrame(r)); g.loop.sleep(); return 1; }"""
with sync_playwright() as p:
    br = p.chromium.launch(executable_path="/usr/bin/google-chrome", args=ARGS)
    sheet = Image.new('RGB', (W * len(SL), H * len(CL)))
    for r, cls in enumerate(CL):
        pg = br.new_context(viewport={"width": 1280, "height": 720}, locale='es-AR').new_page()
        pg.goto(URL + f"?profile=hs&scene=fight&p={cls}&r={'mage' if cls == 'warrior' else 'warrior'}&d=easy&arena={ARENA}&mode=training&debug=1")
        pg.wait_for_function("()=>window.__arena&&window.__arena.match&&window.__arena.match.state==='fighting'", timeout=120000); pg.wait_for_timeout(1500)
        for c, slot in enumerate(SL):
            pg.evaluate("window.__game.loop.wake()"); pg.wait_for_timeout(300)
            pg.evaluate(JS, [slot, TICKS]); pg.wait_for_timeout(120)
            png = pg.screenshot(clip={"x": 470 - 120, "y": 380 - 190, "width": W, "height": H})
            import io; sheet.paste(Image.open(io.BytesIO(png)).convert('RGB'), (c * W, r * H))
            pg.evaluate("window.__game.loop.wake()")
        print(cls, flush=True); pg.context.close()
    br.close()
sheet.save(f"{PRE}_{ARENA}.png"); print('ok', sheet.size)
