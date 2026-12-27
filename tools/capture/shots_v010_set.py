"""Capturas v0.10 de conjuntos: lobby con cada uno de los 6 luchadores y combate en las 3 arenas (Chromium emulado, sin GPU).
Uso: python3 -I tools/capture/shots_v010_set.py <salida>   (necesita `npm run build`)"""
import os, sys
from playwright.sync_api import sync_playwright
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..')
URL = "file://" + os.path.abspath(os.path.join(ROOT, 'dist', 'index.html'))
out = sys.argv[1]; os.makedirs(out, exist_ok=True)
ARGS = ["--use-angle=swiftshader","--enable-unsafe-swiftshader","--ignore-gpu-blocklist","--enable-webgl","--no-sandbox"]
SC = "(()=>{const s=window.__game.scene.getScenes(true);return s.length?s[0].scene.key:null})()"
def until(pg, js, t=40000):
    w = 0
    while w < t:
        if pg.evaluate(js): return True
        pg.wait_for_timeout(100); w += 100
with sync_playwright() as p:
    br = p.chromium.launch(executable_path="/usr/bin/google-chrome", args=ARGS)
    pg = br.new_context(viewport={"width": 1280, "height": 720}, locale='es-AR').new_page(); logs = []
    pg.on("pageerror", lambda e: logs.append(str(e)))
    pg.goto(URL + "?profile=shots2&debug=1"); until(pg, SC + "==='menu'", 60000)
    pg.evaluate("window.__META.settings.tutorialDone=true; window.__META.progress.tutorialDone=true")
    for c in ['warrior', 'mage', 'assassin', 'archer', 'barbarian', 'rogue']:
        pg.evaluate("(c)=>{window.__META.settings.playerClass=c;window.__META.saveSettings();window.__game.scene.getScenes(true).forEach(s=>s.scene.start('menu'))}", c)
        pg.wait_for_timeout(2500); pg.screenshot(path=os.path.join(out, f'lobby_{c}.png')); print('lobby', c, flush=True)
    for a in ['coliseum', 'ruins', 'sanctuary']:
        pg.evaluate("(a)=>window.__game.scene.getScenes(true).forEach(s=>s.scene.start('fight',{player:'archer',rival:'barbarian',difficulty:'easy',mode:'duel',arena:a}))", a)
        until(pg, SC + "==='fight'"); pg.wait_for_timeout(5000); pg.screenshot(path=os.path.join(out, f'arena_{a}.png')); print('arena', a, flush=True)
    print('errores', logs); br.close()
