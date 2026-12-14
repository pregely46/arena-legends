"""Capturas de pantallas (menú, selección, ajustes, estadísticas, combate) de un HTML. Uso: python3 -I tools/capture/screens.py <index.html> <carpeta> <prefijo>"""
import sys, os
from playwright.sync_api import sync_playwright
ARGS=["--use-angle=swiftshader","--enable-unsafe-swiftshader","--ignore-gpu-blocklist","--enable-webgl","--no-sandbox"]
path, out, tag = sys.argv[1], sys.argv[2], sys.argv[3]; os.makedirs(out, exist_ok=True)
pages=[("menu","scene=menu"),("seleccion","scene=select&mode=duel"),("combate","scene=fight&p=warrior&r=mage&d=normal&mode=duel"),("entrenamiento","scene=fight&p=mage&r=dummy&mode=training"),("estadisticas","scene=stats"),("ajustes","scene=settings")]
with sync_playwright() as p:
    b=p.chromium.launch(executable_path="/usr/bin/google-chrome",args=ARGS)
    for name,q in pages:
        pg=b.new_page(viewport={"width":1280,"height":720})
        pg.goto(f"file://{path}?profile=shot&debug=1&{q}")
        if "fight" in q: pg.wait_for_function("window.__arena&&window.__arena.match.state==='fighting'&&window.__arena.match.time>2",timeout=90000)
        else: pg.wait_for_timeout(2500)
        pg.screenshot(path=f"{out}/{tag}_{name}.png"); pg.close()
    b.close()
