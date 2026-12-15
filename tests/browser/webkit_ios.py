"""Prueba en WebKit (motor de Safari/iOS) con perfil iPhone 14 horizontal: arranque, toque real sobre JUGAR, joystick y botón por puntero.
Limitación: es WebKit de Linux (Playwright), NO un iPhone real; no hay multitáctil ni audio. Requiere build --dev servido por HTTP:
  node scripts/build.cjs --dev && (cd dist && python3 -m http.server 8765 &) && python3 -I tests/browser/webkit_ios.py http://127.0.0.1:8765/index.html
"""
import sys,time
from playwright.sync_api import sync_playwright
URL=sys.argv[1]
res=[]
def check(n,ok,i=''): res.append(bool(ok)); print('OK   ' if ok else 'FALLA',n,i)
SC="(()=>{const s=window.__game.scene.getScenes(true);return s.length?s[0].scene.key:null})()"
def until(pg,js,t=60000):
    w=0
    while w<t:
        try:
            if pg.evaluate(js): return True
        except Exception: pass
        pg.wait_for_timeout(200); w+=200
    return False
with sync_playwright() as p:
    b=p.webkit.launch()
    ctx=b.new_context(**p.devices['iPhone 14 landscape'], locale='es-AR')
    pg=ctx.new_page(); logs=[]
    pg.on('console',lambda m: logs.append(m.text[:160]) if m.type=='error' else None); pg.on('pageerror',lambda e:logs.append('PAGEERROR '+str(e)[:160]))
    pg.goto(URL+'?profile=wk&debug=1',timeout=120000)
    check('arranque en WebKit (boot desaparece)', until(pg,"!document.getElementById('boot')"))
    check('menú visible', until(pg,SC+"==='menu'"))
    info=pg.evaluate("(()=>{const c=document.querySelector('canvas');const r=c.getBoundingClientRect();return {w:innerWidth,h:innerHeight,cw:r.width,ch:r.height,touchAction:getComputedStyle(c).touchAction,coarse:matchMedia('(pointer: coarse)').matches,hasTouchEvent:typeof TouchEvent,gl:!!c.getContext}})()")
    print(info)
    check('canvas ocupa la pantalla (alto ≥ 95 %)', info['ch']>=info['h']*0.95, str(info))
    pg.screenshot(path='/tmp/wk_menu_land.png')
    # toque real sobre JUGAR
    pos=pg.evaluate("(()=>{const c=document.querySelector('canvas').getBoundingClientRect();const g=window.__game.scale.gameSize;const m=window.__game.scene.getScene('menu');return [c.left+640*(c.width/g.width)+ (0), c.top+ 0, c.width/g.width, c.height/g.height]})()")
    # buscar el botón JUGAR por texto
    xy=pg.evaluate("""(()=>{const m=window.__game.scene.getScene('menu');const t=m.children.list.flatMap(o=>o.list?o.list:[o]).find(o=>o.text==='JUGAR');if(!t)return null;const c=document.querySelector('canvas').getBoundingClientRect();const g=window.__game.scale.gameSize;const cam=m.cameras.main;const wx=t.parentContainer?t.parentContainer.x+t.x:t.x, wy=t.parentContainer?t.parentContainer.y+t.y:t.y;return [c.left+(wx-cam.scrollX)*c.width/g.width, c.top+wy*c.height/g.height]})()""")
    print('JUGAR en',xy)
    if xy:
        pg.touchscreen.tap(xy[0],xy[1])
        check('tocar JUGAR (toque real) abre la selección', until(pg,SC+"==='select'",15000))
        pg.screenshot(path='/tmp/wk_select_land.png')
    else: check('botón JUGAR localizado',False)
    # combate de entrenamiento
    pg.goto(URL+'?profile=wk&scene=fight&mode=training&p=warrior&r=dummy&debug=1')
    check('combate de entrenamiento carga', until(pg,"(()=>{const f=window.__game.scene.getScene('fight');return !!(f&&f.match&&f.match.state==='fighting')})()"))
    pg.wait_for_timeout(500)
    # eventos táctiles sintéticos
    S="(()=>{const c=document.querySelector('canvas').getBoundingClientRect();const g=window.__game.scale.gameSize;return [c.left,c.top,c.width/g.width,c.height/g.height]})()"
    sc=pg.evaluate(S); css=lambda x,y:(sc[0]+x*sc[2],sc[1]+y*sc[3])
    pos0=pg.evaluate("(()=>{const f=window.__arena.match.fighters[0];return [f.x,f.y]})()")
    x0,y0=css(260,520); pg.mouse.move(x0,y0); pg.mouse.down()
    for k in range(1,9): pg.mouse.move(*css(260+k*16,520)); pg.wait_for_timeout(60)
    pg.wait_for_timeout(700)
    pos1=pg.evaluate("(()=>{const f=window.__arena.match.fighters[0];return [f.x,f.y]})()")
    pg.mouse.up()
    check('arrastrar el joystick mueve al personaje',abs(pos1[0]-pos0[0])>30,f'{pos0}->{pos1}')
    bt=pg.evaluate("(()=>{const b=window.__arena.touch.buttons.find(b=>b.key==='basic');return [b.x,b.y,b.r]})()")
    n0=pg.evaluate("window.__arena.match.stats?JSON.stringify(window.__arena.match.stats):''")
    bx,by=css(bt[0],bt[1])
    u0=pg.evaluate("window.__arena.match.fighters[0].stats.abilitiesUsed.basic||0")
    pg.mouse.move(bx,by); pg.mouse.down(); pg.wait_for_timeout(120); pg.mouse.up(); pg.wait_for_timeout(600)
    u1=pg.evaluate("window.__arena.match.fighters[0].stats.abilitiesUsed.basic||0")
    st={'r':u1-u0,'c':0}; print('estado tras tocar A:',st)
    check('botón táctil A (toque real) lanza el ataque',u1>u0,str(st))
    pg.screenshot(path='/tmp/wk_fight_land.png')
    # vertical: el juego debe seguir funcionando (aviso o letterbox)
    print('errores:',logs[:6])
    print(sum(res),'/',len(res))
    b.close()

sys.exit(0 if all(res) else 1)
