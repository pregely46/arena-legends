"""Jugador por teclado que persigue y ataca (sólo pulsa teclas; lee las posiciones como lo haría una persona mirando la pantalla). Sirve para capturar una victoria natural.
Uso: python3 -I tools/capture/natural_chase.py <index.html> <carpeta> <prefijo> [jugador] [rival] [dificultad]"""
import sys, os
from playwright.sync_api import sync_playwright
ARGS=["--use-angle=swiftshader","--enable-unsafe-swiftshader","--ignore-gpu-blocklist","--enable-webgl","--no-sandbox","--autoplay-policy=no-user-gesture-required"]
path,out,tag=sys.argv[1:4]; pl=sys.argv[4] if len(sys.argv)>4 else 'warrior'; rv=sys.argv[5] if len(sys.argv)>5 else 'mage'; df=sys.argv[6] if len(sys.argv)>6 else 'easy'
os.makedirs(out,exist_ok=True)
ATK={'warrior':['KeyA','KeyA','KeyS','KeyD','KeyF'],'mage':['KeyA','KeyS','KeyS','KeyD','KeyF']}
with sync_playwright() as p:
    b=p.chromium.launch(executable_path="/usr/bin/google-chrome",args=ARGS); pg=b.new_page(viewport={"width":1280,"height":720})
    pg.goto(f"file://{path}?profile=cap&debug=1&scene=fight&p={pl}&r={rv}&d={df}&mode=duel")
    pg.wait_for_function("window.__arena&&window.__arena.match.state==='fighting'",timeout=90000)
    n=0; shots=0
    for step in range(900):
        st=pg.evaluate("(()=>{const m=window.__arena.match;const f=m.fighters;return {s:m.state,x:f.map(a=>a.x),y:f.map(a=>a.y),hp:f.map(a=>Math.round(a.hp))}})()")
        if st['s']=='ended': break
        dx=st['x'][1]-st['x'][0]; dy=st['y'][1]-st['y'][0]; keys=[]
        if abs(dx)>20: keys.append('ArrowRight' if dx>0 else 'ArrowLeft')
        if abs(dy)>20: keys.append('ArrowDown' if dy>0 else 'ArrowUp')
        for k in keys: pg.keyboard.down(k)
        dist=(dx*dx+dy*dy)**.5
        if dist<(150 if pl=='warrior' else 520): pg.keyboard.press(ATK[pl][n%5]); n+=1
        pg.wait_for_timeout(170)
        for k in keys: pg.keyboard.up(k)
        if step%60==30 and shots<3: pg.screenshot(path=f"{out}/{tag}_mid{shots}.png"); shots+=1
    print(tag,'fin',pg.evaluate("window.__arena.match.state"),st['hp'],'t=',pg.evaluate("window.__arena.match.time"))
    pg.wait_for_timeout(2500); pg.screenshot(path=f"{out}/{tag}_final.png"); b.close()
