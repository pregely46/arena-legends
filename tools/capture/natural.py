"""Combate natural con el teclado real (sin tocar vida, posiciones, recargas ni resultado) y capturas en momentos de acción.
Uso: python3 -I tools/capture/natural.py <index.html> <carpeta salida> <prefijo> [jugador] [rival] [dificultad] [semilla]
Se acerca al rival, ataca con distintas habilidades y guarda una captura cuando el Guerrero/Mago empieza una animación nueva (una vez por animación)."""
import sys, random, os
from playwright.sync_api import sync_playwright
ARGS=["--use-angle=swiftshader","--enable-unsafe-swiftshader","--ignore-gpu-blocklist","--enable-webgl","--no-sandbox","--autoplay-policy=no-user-gesture-required"]
path, out, tag = sys.argv[1], sys.argv[2], sys.argv[3]
pl = sys.argv[4] if len(sys.argv) > 4 else 'warrior'; rv = sys.argv[5] if len(sys.argv) > 5 else 'mage'
df = sys.argv[6] if len(sys.argv) > 6 else 'normal'; seed = int(sys.argv[7]) if len(sys.argv) > 7 else 3
os.makedirs(out, exist_ok=True)
random.seed(seed)
KEYS = {'warrior': ['KeyA','KeyA','KeyA','KeyS','KeyD','KeyF','KeyQ','KeyR','Space'], 'mage': ['KeyA','KeyA','KeyS','KeyS','KeyD','KeyF','KeyQ','KeyR','Space']}
with sync_playwright() as p:
    b = p.chromium.launch(executable_path="/usr/bin/google-chrome", args=ARGS)
    pg = b.new_page(viewport={"width":1280,"height":720})
    pg.goto(f"file://{path}?profile=cap&debug=1&scene=fight&p={pl}&r={rv}&d={df}&mode=duel")
    pg.wait_for_function("window.__arena&&window.__arena.match.state==='fighting'", timeout=90000)
    seen = set(); log = []
    for step in range(700):
        st = pg.evaluate("(()=>{const f=window.__arena;const m=f.match;return {s:m.state,t:m.time,v:f.views.map(v=>v.debug||null),hp:m.fighters.map(x=>Math.round(x.hp))}})()")
        if st['s'] == 'ended': break
        for i, d in enumerate(st['v']):
            if d and (i, d['anim']) not in seen and d['anim'] not in ('idle', 'run'):
                seen.add((i, d['anim'])); pg.screenshot(path=f"{out}/{tag}_{i}_{d['anim']}.png"); log.append((round(st['t'], 1), i, d['anim'], d['frame'], d['dir']))
        mv = random.choice(['ArrowRight', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowLeft'])
        pg.keyboard.down(mv); pg.keyboard.press(random.choice(KEYS[pl])); pg.wait_for_timeout(180); pg.keyboard.up(mv)
    print(tag, 'fin:', pg.evaluate("window.__arena.match.state"), st['hp'], 'anims vistas:', sorted(a for _, a in seen))
    pg.screenshot(path=f"{out}/{tag}_final.png")
    b.close()
