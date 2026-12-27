"""Prueba del bug «el ícono de habilidad crece al terminar la recarga» (v0.10): tamaño CONSTANTE de cada ícono del HUD y de los botones táctiles,
en las 6 clases, con varias habilidades recuperándose a la vez, en PC (ratón/teclado) y móvil emulado (táctil, 844x390 y 1560x720).
Uso: python3 -I tests/browser/hud_icons.py [ruta/index.html]   (sobre dist/ de producción)"""
import os, sys
from playwright.sync_api import sync_playwright
PATH = sys.argv[1] if len(sys.argv) > 1 else os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'dist', 'index.html')
URL = "file://" + PATH
res = []
def check(n, ok, i=''): res.append(bool(ok)); print('OK   ' if ok else 'FALLA', n, i)
FIGHTING = "(()=>{const f=window.__game.scene.getScene('fight');return !!(f&&f.match&&f.match.state==='fighting'&&f.scene.isActive())})()"
ARGS = ["--use-angle=swiftshader","--enable-unsafe-swiftshader","--ignore-gpu-blocklist","--enable-webgl","--no-sandbox"]
CLASSES = ['warrior', 'mage', 'assassin', 'archer', 'barbarian', 'rogue']
def until(pg, js, t=60000):
    w = 0
    while w < t:
        try:
            if pg.evaluate(js): return True
        except Exception: pass
        pg.wait_for_timeout(100); w += 100
    return False
# Fuerza que TODAS las habilidades terminen su recarga casi a la vez (escalonadas 0,15–0,45 s) y muestrea los tamaños de los íconos cada 40 ms durante 1,6 s.
SAMPLE = """async (touch)=>{
  const f=window.__game.scene.getScene('fight'), me=f.match.fighters[0];
  const slots=['basic','a1','a2','a3','a4','ult','dodge'];
  slots.forEach((s,i)=>{ if(me.cd[s]!==undefined) me.cd[s]=0.15+0.05*i; });
  const get=()=>{ const a=[]; if(touch){ for(const [k,im] of f.touch.icons) a.push([k,im.displayWidth,im.displayHeight,im.scaleX,im.x,im.y]); }
    else f.hud.slots.forEach(s=>a.push([s.slot,s.icon.displayWidth,s.icon.displayHeight,s.icon.scaleX,s.icon.x,s.icon.y])); return a; };
  const out=[]; const t0=performance.now();
  const allReady=()=>slots.every(s=>me.cd[s]===undefined||me.cd[s]<=0);
  // se muestrea hasta que TODAS estén listas y luego 1,2 s más (el pulso dura 0,26 s de reloj del juego; sin GPU el juego va más lento que el reloj)
  let tReady=0;
  while(performance.now()-t0<20000){ out.push(get()); if(allReady()){ if(!tReady) tReady=performance.now(); if(performance.now()-tReady>1200) break; } await new Promise(r=>setTimeout(r,40)); }
  const last=get(); out.push(last);
  const rr={}; if(touch) f.touch.buttons.forEach(b=>{ if(b.r) rr[b.key]=b.r; });
  return {out,rr}; }"""
def analyse(label, samples, spacing, maxpop, base=56):
    sizes = [(s[1], s[2]) for fr in samples for s in fr]
    wmax = max(w for w, h in sizes); wmin = min(w for w, h in sizes)
    square = all(abs(w - h) < 0.01 for w, h in sizes)
    last = {s[0]: s[1] for s in samples[-1]}
    # al final del muestreo cada ícono debe medir exactamente su tamaño base (la misma medida que tenía antes de recargar)
    same = all(abs(v - base) < 0.01 for v in last.values())
    check(f"{label}: íconos cuadrados todo el tiempo", square)
    check(f"{label}: ningún ícono supera el tope del pulso ({maxpop:.1f}px): máx {wmax:.1f}px", wmax <= maxpop + 0.6)
    check(f"{label}: al terminar de pulsar cada ícono vuelve a su tamaño base", same, str(last))
    check(f"{label}: ningún ícono se superpone con su vecino (ancho ≤ separación {spacing}px)", wmax < spacing, f"{wmax:.1f}")
    check(f"{label}: ningún ícono está cerca del tamaño nativo del PNG (128px)", wmax < 100, f"{wmax:.1f}")
with sync_playwright() as p:
    b = p.chromium.launch(executable_path="/usr/bin/google-chrome", args=ARGS)
    logs = []
    def mk(w, h, touch):
        ctx = b.new_context(viewport={"width": w, "height": h}, has_touch=touch, is_mobile=touch, device_scale_factor=1, locale="es-AR")
        pg = ctx.new_page(); pg.on("pageerror", lambda e: logs.append(str(e))); return pg
    # --- PC: HUD de ranuras (62px, ícono 56), las 6 clases, vs IA y entrenamiento
    for cls in CLASSES:
        pg = mk(1280, 720, False)
        pg.goto(URL + f"?profile=hi&scene=fight&mode={'training' if cls in ('mage','rogue') else 'duel'}&p={cls}&r={'dummy' if cls in ('mage','rogue') else 'warrior'}&debug=1&noai=1")
        if not until(pg, FIGHTING): check(f"PC {cls}: carga el combate", False); continue
        pg.wait_for_timeout(800)
        s = pg.evaluate(SAMPLE, False)['out']
        analyse(f"PC {cls}", s, 72, 56 * 1.25)
        pg.context.close()
    # --- móvil emulado: botones táctiles (r×1,55 constante)
    for (w, h) in ((844, 390), (1560, 720)):
        for cls in CLASSES:
            pg = mk(w, h, True)
            pg.goto(URL + f"?profile=hi&scene=fight&mode=training&p={cls}&r=dummy&debug=1")
            if not until(pg, FIGHTING): check(f"móvil {w}x{h} {cls}: carga el combate", False); continue
            pg.wait_for_timeout(800)
            if not pg.evaluate("window.__arena.touch.visible"): check(f"móvil {w}x{h} {cls}: controles táctiles visibles", False); continue
            d = pg.evaluate(SAMPLE, True); s, rr = d['out'], d['rr']
            r = {k: [x[1] for fr in s for x in fr if x[0] == k] for k in [x[0] for x in s[0]]}
            check(f"móvil {w}x{h} {cls}: cada botón mide SIEMPRE r×1,55 (tamaño fijo, también al terminar la recarga)", all(all(abs(v - rr[k] * 1.55) < 0.01 for v in vs) for k, vs in r.items() if k in rr) and len(rr) >= 5, str({k: (round(min(v), 1), round(max(v), 1), rr.get(k)) for k, v in r.items()}))
            check(f"móvil {w}x{h} {cls}: ningún ícono táctil supera el diámetro de su botón", all(max(v) <= 2 * rr[k] for k, v in r.items() if k in rr))
            pg.context.close()
    check("sin errores de consola", not logs, str(logs[:3]))
    b.close()
print(f"\n{sum(res)}/{len(res)} comprobaciones correctas"); sys.exit(0 if all(res) else 1)
