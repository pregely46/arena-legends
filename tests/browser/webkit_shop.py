"""Prueba en WebKit (motor de Safari/iOS) con perfil iPhone 14 horizontal: compra de un objeto con toques reales, equipamiento y persistencia.
Limitación: es WebKit de Linux (Playwright) emulando un iPhone, NO un iPhone real; no hay audio.
Uso: (cd dist && python3 -m http.server 8766 &) ; PLAYWRIGHT_BROWSERS_PATH=... python3 -I tests/browser/webkit_shop.py http://127.0.0.1:8766/index.html   (build de producción)"""
import os, sys
from playwright.sync_api import sync_playwright
PATH = sys.argv[1] if len(sys.argv) > 1 and not sys.argv[1].startswith('http') else os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'dist', 'index.html')
# WebKit no conserva localStorage en file://: se sirve dist/ por HTTP (python3 -m http.server 8766 --directory dist) y se pasa la URL
URL = (sys.argv[1] if len(sys.argv) > 1 and sys.argv[1].startswith('http') else "file://" + PATH) + "?profile=wks&debug=1"
res = []
def check(n, ok, i=''): res.append(bool(ok)); print('OK   ' if ok else 'FALLA', n, i)
SC = "(()=>{const s=window.__game.scene.getScenes(true);return s.length?s[0].scene.key:null})()"
def until(pg, js, t=60000):
    w = 0
    while w < t:
        try:
            if pg.evaluate(js): return True
        except Exception: pass
        pg.wait_for_timeout(200); w += 200
    return False
# posición en pantalla (px CSS) del objeto de una escena que cumpla `pred` (texto del botón o contenedor de tarjeta)
LOC = """([scene, pred])=>{const s=window.__game.scene.getScene(scene);const all=[];const walk=o=>{all.push(o);(o.list||[]).forEach(walk)};s.children.list.forEach(walk);
const o=all.find(new Function('o','return '+pred));if(!o)return null;const m=o.getWorldTransformMatrix();const c=document.querySelector('canvas').getBoundingClientRect();const g=window.__game.scale.gameSize;const cam=s.cameras.main;
const b=o.getBounds?o.getBounds():null;const wx=b?b.centerX:m.tx, wy=b?b.centerY:m.ty;   // v0.10: el centro del objeto (los ítems del lobby tienen el origen en el borde izquierdo)
return [c.left+(wx-cam.scrollX)*c.width/g.width, c.top+(wy-cam.scrollY)*c.height/g.height]}"""
def tap(pg, scene, pred):
    xy = pg.evaluate(LOC, [scene, pred]); 
    if not xy: return False
    pg.touchscreen.tap(xy[0], xy[1]); return True
S = lambda pg: pg.evaluate("JSON.parse(JSON.stringify(window.__META.shop))")
with sync_playwright() as p:
    b = p.webkit.launch()
    ctx = b.new_context(**p.devices['iPhone 14 landscape'], locale='es-AR')
    pg = ctx.new_page(); logs = []
    pg.on('console', lambda m: logs.append(m.text[:160]) if m.type == 'error' else None); pg.on('pageerror', lambda e: logs.append('PAGEERROR ' + str(e)[:160]))
    pg.goto(URL, timeout=120000)
    check('arranque en WebKit', until(pg, "!document.getElementById('boot')") and until(pg, SC + "==='menu'"))
    check('saldo inicial 500', S(pg)['coins'] == 500)
    check('tocar TIENDA (toque real) abre la tienda', tap(pg, 'menu', "o.label&&o.label.text==='Tienda'") and until(pg, SC + "==='shop'", 20000))
    until(pg, "window.__game.scene.getScene('shop').cards.length>0 && window.__game.scene.getScene('shop').cardTex.size>=3", 40000); pg.wait_for_timeout(500)
    pg.screenshot(path=os.path.join(os.environ.get('SHOTS', '/tmp'), 'wk_shop.png'))
    check('tocar la categoría Armas', tap(pg, 'shop', "o.label&&o.label.text==='Armas'")); pg.wait_for_timeout(600)
    pg.evaluate("window.__META.shop.coins=2000")
    # tocar la primera tarjeta no poseída (la selecciona) y «Comprar»
    ok = pg.evaluate("(()=>{const s=window.__game.scene.getScene('shop');const c=s.cards.find(x=>x.item&&x.item.acquire.how==='shop'&&!s.has(x.item)&&x.item!==s.sel);window.__tapItem=c.item.id;return !!c})()")
    id_ = pg.evaluate("window.__tapItem")
    pg.evaluate("(()=>{const s=window.__game.scene.getScene('shop');const c=s.cards.find(x=>x.item&&x.item.id===window.__tapItem);window.__cardRef=c;})()")
    xy = pg.evaluate("""(()=>{const s=window.__game.scene.getScene('shop');const m=window.__cardRef.c.getWorldTransformMatrix();const r=document.querySelector('canvas').getBoundingClientRect();const g=window.__game.scale.gameSize;const cam=s.cameras.main;return [r.left+(m.tx-cam.scrollX)*r.width/g.width,r.top+(m.ty-cam.scrollY)*r.height/g.height]})()""")
    pg.touchscreen.tap(xy[0], xy[1]); pg.wait_for_timeout(500)
    check('tocar una tarjeta la selecciona y muestra la vista previa', pg.evaluate("window.__game.scene.getScene('shop').sel.id") == id_, id_)
    price = pg.evaluate("window.__game.scene.getScene('shop').sel.acquire.price")
    check('tocar COMPRAR abre la confirmación', tap(pg, 'shop', "o.label&&o.label.text==='Comprar'") and until(pg, "window.__game.scene.getScene('shop').children.list.some(o=>o.depth>=60000)", 15000))
    pg.wait_for_timeout(300)
    check('confirmar con el dedo compra y descuenta', tap(pg, 'shop', "o.depth>=60000&&o.label&&o.label.text==='Comprar'") and until(pg, "window.__META.shop.owned.length>0", 10000) and S(pg)['coins'] == 2000 - price, f"{S(pg)['coins']}")
    pg.reload(); until(pg, SC + "==='menu'")
    s = S(pg)
    check('tras recargar el objeto y el saldo se conservan', id_ in s['owned'] and s['coins'] == 2000 - price)
    errs = [l for l in logs if 'audio device' not in l]
    check('sin errores (salvo el dispositivo de audio, que Linux WebKit no tiene)', not errs, str(errs[:3]))
    b.close()
print(f"{sum(res)} / {len(res)}")
sys.exit(0 if all(res) else 1)
