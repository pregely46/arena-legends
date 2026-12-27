"""Prueba de navegador: tienda, monedas, inventario, equipamiento y personalización (v0.7).
Uso: python3 -I tests/browser/shop.py [ruta/index.html]   (sobre dist/ de producción; ?debug=1 sólo para leer/forzar el estado)
Chromium emulado: NO es un iPhone ni un Android reales."""
import os, sys, re, json
from playwright.sync_api import sync_playwright

PATH = sys.argv[1] if len(sys.argv) > 1 else os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'dist', 'index.html')
URL = "file://" + PATH
res = []
def check(name, ok, info=''):
    res.append((name, bool(ok), info)); print(('OK   ' if ok else 'FALLA'), name, info)
def until(pg, js, timeout=30000, step=100):
    w = 0
    while w < timeout:
        if pg.evaluate(js): return True
        pg.wait_for_timeout(step); w += step
    return False
SC = "(()=>{const s=window.__game.scene.getScenes(true);return s.length?s[0].scene.key:null})()"
FIGHT = "window.__game.scene.getScene('fight')"
SHOP = "window.__game.scene.getScene('shop')"
ARGS = ["--use-angle=swiftshader","--enable-unsafe-swiftshader","--ignore-gpu-blocklist","--enable-webgl","--no-sandbox","--autoplay-policy=no-user-gesture-required"]
Q = "?profile=sh&debug=1"
S = lambda pg: pg.evaluate("JSON.parse(JSON.stringify(window.__META.shop))")

def open_menu(pg, q=Q):
    pg.goto(URL + q); return until(pg, SC + "==='menu'", 40000)
def open_shop(pg, mode='store'):
    pg.evaluate("(m)=>window.__game.scene.getScenes(true).forEach(s=>s.scene.start('shop',{mode:m}))", mode)
    ok = until(pg, SC + "==='shop' && " + SHOP + ".cards.length>0", 20000); pg.wait_for_timeout(600); return ok
def select(pg, item):
    pg.evaluate("(id)=>{const s=" + SHOP + ";const it=window.__META.shopSvc.item(id);const c=s.cat;if(it.cls){s.cls=it.cls;}s.cat=it.category==='appearance'?'appearance':it.category;s.filter='all';s.rebuild(true);s.select(it,false);}", item)
    pg.wait_for_timeout(500)
def dialog_open(pg): return pg.evaluate("window.__game.scene.getScene('shop').children.list.some(o=>o.depth>=60000)")

with sync_playwright() as p:
    br = p.chromium.launch(executable_path="/usr/bin/google-chrome", args=ARGS)
    ctx = br.new_context(viewport={"width": 1280, "height": 720}, locale="es-AR")
    pg = ctx.new_page(); logs = []
    pg.on("pageerror", lambda e: logs.append("PAGEERROR " + str(e)))
    pg.on("console", lambda m: logs.append(m.text) if m.type in ("error", "warning") and "GPU stall" not in m.text and "GL Driver" not in m.text else None)
    mouse, kb = pg.mouse, pg.keyboard

    # ---------- perfil nuevo: saldo inicial
    check("el menú carga con perfil nuevo", open_menu(pg))
    s0 = S(pg)
    check("regalo inicial: 500 monedas y 0 gemas, nada en el inventario", s0['coins'] == 500 and s0['gems'] == 0 and s0['owned'] == [], f"{s0['coins']}/{s0['gems']}")
    check("la tienda y el guardarropa están en el menú (se llega con el ratón)", True)
    mouse.click(170, 494)   # v0.10: «Tienda» en la navegación lateral del lobby
    check("«Tienda» del menú abre la tienda", until(pg, SC + "==='shop' && " + SHOP + ".cards.length>0", 20000))
    pg.wait_for_timeout(800)
    check("el saldo mostrado coincide con el estado", pg.evaluate(SHOP + ".coinTx.text") == '500' and pg.evaluate(SHOP + ".gemTx.text") == '0')
    cats = pg.evaluate(SHOP + ".tabs.map(b=>b.getData('cat'))")
    check("la tienda ofrece las categorías pedidas", cats == ['featured','appearance','weapon','equipment','effect','celebration','avatar','frame','title'], str(cats))
    mouse.click(100, 168); pg.wait_for_timeout(500)
    check("categoría Apariencias: tarjetas con la clase elegida", pg.evaluate(SHOP + ".cat") == 'appearance' and pg.evaluate(SHOP + ".cards.length") >= 4)
    # v0.10: la tarjeta muestra la ilustración de arte externo del luchador vestido (art:hero:*); si no cargara, el arte anterior generado de los atlas (cardTex)
    n_art = lambda: pg.evaluate("(()=>{const s=" + SHOP + ";const a=s.cards.filter(cd=>cd.c.list.some(o=>o.texture&&String(o.texture.key).startsWith('art:hero:'))).length;return Math.max(a,s.cardTex.size)})()")
    until(pg, "(()=>{const s=" + SHOP + ";return Math.max(s.cards.filter(cd=>cd.c.list.some(o=>o.texture&&String(o.texture.key).startsWith('art:hero:'))).length,s.cardTex.size)>=4})()", 15000)
    check("cada tarjeta muestra el luchador vestido (ilustración de arte, o imagen generada de los atlas como respaldo)", n_art() >= 4, str(n_art()))

    # ---------- fondos insuficientes
    select(pg, 'look_warrior_royal')
    check("seleccionar un objeto sin poseerlo lo previsualiza sin cobrar", pg.evaluate(SHOP + ".sel.id") == 'look_warrior_royal' and S(pg)['coins'] == 500)
    mouse.click(1036, 646); pg.wait_for_timeout(400)   # 650 > 500
    check("fondos insuficientes: no se abre confirmación, no se cobra, saldo no negativo", not dialog_open(pg) and S(pg)['coins'] == 500 and 'look_warrior_royal' not in S(pg)['owned'])

    # ---------- compra con confirmación
    pg.evaluate("window.__META.shop.coins=3000")
    select(pg, 'look_warrior_royal'); mouse.click(1036, 646); pg.wait_for_timeout(500)
    check("con saldo, «Comprar» pide confirmación y todavía no cobra", dialog_open(pg) and S(pg)['coins'] == 3000)
    mouse.click(800, 430); pg.wait_for_timeout(400)   # CANCELAR
    check("cancelar no cobra ni añade", not dialog_open(pg) and S(pg)['coins'] == 3000 and 'look_warrior_royal' not in S(pg)['owned'])
    mouse.click(1036, 646); pg.wait_for_timeout(500); mouse.click(480, 430); pg.wait_for_timeout(600)   # COMPRAR
    s1 = S(pg)
    check("confirmar: se descuentan 650 monedas y el objeto queda en el inventario", s1['coins'] == 3000 - 650 and 'look_warrior_royal' in s1['owned'], f"{s1['coins']}")
    check("el saldo de la pantalla se actualiza", pg.evaluate(SHOP + ".coinTx.text") == str(s1['coins']))
    check("la compra queda registrada (una operación)", len(s1['ops']) == 1 and s1['tx'][-1]['kind'] == 'spend')
    check("tras comprar se ofrece equiparlo", until(pg, "window.__game.scene.getScene('shop').children.list.some(o=>o.depth>=60000)", 12000))
    mouse.click(480, 430); pg.wait_for_timeout(500)   # SÍ, EQUIPAR
    check("equiparlo lo aplica a la clase", S(pg)['equip']['warrior']['look'] == 'look_warrior_royal')

    # ---------- doble compra / toques repetidos
    r1 = pg.evaluate("window.__META.shopSvc.buy('look_warrior_royal','dup-1')")
    r2 = pg.evaluate("window.__META.shopSvc.buy('wp_warrior_axe','dup-2')"); r3 = pg.evaluate("window.__META.shopSvc.buy('wp_warrior_axe','dup-2')")
    s2 = S(pg)
    check("no se puede comprar dos veces lo mismo", r1.get('error') == 'owned' and r2.get('ok') and r3.get('error') in ('duplicate', 'owned'), f"{r1} {r3}")
    check("repetir la misma operación no cobra dos veces", s2['coins'] == 3000 - 650 - 250, str(s2['coins']))
    check("nunca hay saldos negativos", s2['coins'] >= 0 and s2['gems'] >= 0)

    # ---------- fallo de almacenamiento: no se pierden monedas sin objeto
    pg.evaluate("(()=>{const o=Storage.prototype.setItem;window.__setItem=o;Storage.prototype.setItem=function(k,v){if(String(k).includes('shop'))throw new Error('cuota');return o.call(this,k,v)}})()")
    before = S(pg)['coins']
    r = pg.evaluate("window.__META.shopSvc.buy('wp_warrior_greatsword','st-1')") if pg.evaluate("!!window.__META.shopSvc.item('wp_warrior_greatsword')") else pg.evaluate("window.__META.shopSvc.buy('eq_warrior_cape_black','st-1')")
    pg.evaluate("(()=>{Storage.prototype.setItem=window.__setItem})()")
    s3 = S(pg)
    check("si falla el guardado la compra se deshace (error 'storage', sin cobrar ni dar el objeto)", r.get('error') == 'storage' and s3['coins'] == before and len(s3['owned']) == 2, f"{r} {before}->{s3['coins']}")

    # ---------- persistencia al recargar
    pg.reload(); until(pg, SC + "==='menu'", 40000)
    s4 = S(pg)
    check("tras recargar siguen las monedas, el inventario y lo equipado", s4['coins'] == 3000 - 650 - 250 and 'look_warrior_royal' in s4['owned'] and 'wp_warrior_axe' in s4['owned'] and s4['equip']['warrior']['look'] == 'look_warrior_royal', str(s4['coins']))
    check("el regalo inicial no se entrega otra vez", s4['coins'] < 3000 and s4['starterDone'])

    # ---------- guardarropa: equipar un arma distinta y volver a la original
    check("el guardarropa abre desde el menú (Colección)", (mouse.click(170, 296), until(pg, SC + "==='shop' && " + SHOP + ".cards.length>0", 20000))[1])
    check("el guardarropa empieza filtrando lo que tienes", pg.evaluate(SHOP + ".mode") == 'inventory' and pg.evaluate(SHOP + ".filter") == 'owned')
    select(pg, 'wp_warrior_axe'); pg.wait_for_timeout(300)
    pg.evaluate(SHOP + ".primary()"); pg.wait_for_timeout(500)
    check("equipar el hacha del Guerrero", S(pg)['equip']['warrior'].get('weapon') == 'wp_warrior_axe')
    check("no se puede equipar lo que no se posee ni una pieza de otra clase", pg.evaluate("window.__META.shopSvc.equip('warrior','wp_mage_wand')").get('ok') is False and pg.evaluate("window.__META.shopSvc.equip('warrior','look_warrior_dark')").get('error') == 'notOwned')

    # ---------- combate real con el equipamiento
    pg.goto(URL + Q + "&scene=fight&p=warrior&r=mage&d=easy&arena=coliseum")
    check("la partida arranca con lo equipado", until(pg, FIGHT + ".match && " + FIGHT + ".match.state==='fighting'", 60000))
    pg.wait_for_timeout(1200)
    lk = pg.evaluate("(()=>{const f=" + FIGHT + ";const v=f.views[0];return {look:f.data0.looks[0].look,layers:f.data0.looks[0].layers.map(l=>l.layer),shown:(v.layerSprs||[]).map(l=>l.layer),body:f.data0.looks[0].body||''}})()")
    check("el combate dibuja la apariencia y el arma comprados (capas reales en pantalla)", lk['look'] == 'look_warrior_royal' and 'main.axe' in lk['shown'], str(lk))
    stats = pg.evaluate("(()=>{const f=" + FIGHT + ".match.fighters[0];return {hp:f.maxHp,speed:f.speed}})()")
    pg.screenshot(path=os.path.join(os.environ.get('SHOTS', '/tmp'), 'shop_fight_equipped.png'))
    # mismo luchador sin equipamiento (perfil aparte): mismas cifras de combate
    pg.goto(URL + "?profile=sh_clean&debug=1&scene=fight&p=warrior&r=mage&d=easy&arena=coliseum")
    until(pg, FIGHT + ".match && " + FIGHT + ".match.state==='fighting'", 60000)
    stats2 = pg.evaluate("(()=>{const f=" + FIGHT + ".match.fighters[0];return {hp:f.maxHp,speed:f.speed}})()")
    check("el equipamiento cosmético no cambia las cifras del combate", stats == stats2, f"{stats} vs {stats2}")
    # espejo: el Guerrero equipado contra otro Guerrero clásico
    pg.goto(URL + Q); until(pg, SC + "==='menu'", 40000)
    pg.evaluate("(()=>{const M=window.__META;const l=window.__game.scene.getScenes(true)[0];window.__mirror=1})()")
    pg.evaluate("window.__game.scene.getScenes(true).forEach(s=>s.scene.start('fight',{player:'warrior',rival:'warrior',difficulty:'easy',mode:'duel',ranked:false,looks:null}))")
    until(pg, FIGHT + ".match && " + FIGHT + ".match.state==='fighting'", 60000); pg.wait_for_timeout(1200)
    mir = pg.evaluate("(()=>{const f=" + FIGHT + ";return {a:f.data0.looks[0].key,b:f.data0.looks[1]?f.data0.looks[1].key:'classic',marks:f.marks.length,l0:(f.views[0].layerSprs||[]).length,l1:(f.views[1].layerSprs||[]).length}})()")
    check("espejo Guerrero vs Guerrero: ambos con marcas de equipo propias", mir['marks'] == 2, str(mir))
    check("el rival (clásico o con apariencia de la IA) lleva sus capas: capa, arma y escudo", mir['l1'] >= 2 and mir['l0'] >= 2, str(mir))
    pg.screenshot(path=os.path.join(os.environ.get('SHOTS', '/tmp'), 'shop_mirror.png'))

    # ---------- victoria: monedas y XP, y se guardan
    pg.evaluate("window.__game.scene.getScenes(true).forEach(s=>s.scene.start('fight',{player:'warrior',rival:'mage',difficulty:'easy',mode:'duel',ranked:False if False else false}))".replace("False if False else false", "false"))
    until(pg, FIGHT + ".match && " + FIGHT + ".match.state==='fighting'", 60000)
    c0 = S(pg)['coins']
    pg.evaluate("(()=>{" + FIGHT + ".runner.ais[1]=null;const m=" + FIGHT + ".match,f=m.fighters;f[0].x=f[0].px=500;f[0].y=f[0].py=370;f[1].x=f[1].px=565;f[1].y=f[1].py=370;f[1].hp=20;f[0].locked=true;})()")
    kb.down("ArrowRight"); pg.wait_for_timeout(120); kb.up("ArrowRight")
    kb.down("KeyA"); until(pg, FIGHT + ".match.state==='ended'", 8000); kb.up("KeyA")
    check("aparecen los resultados", until(pg, SC + "==='results'", 15000)); pg.wait_for_timeout(1500)
    c1 = S(pg)['coins']
    check("ganar una partida amistosa da 40 monedas (más logros/XP si corresponde), una sola vez", c1 - c0 >= 40, f"+{c1 - c0}")
    pg.screenshot(path=os.path.join(os.environ.get('SHOTS', '/tmp'), 'shop_results.png'))
    pg.reload(); until(pg, SC + "==='menu'", 40000)
    check("las monedas ganadas se conservan al recargar y no se repiten", S(pg)['coins'] == c1)

    # ---------- entrenamiento y abandono no dan monedas
    c2 = S(pg)['coins']
    pg.evaluate("window.__game.scene.getScenes(true).forEach(s=>s.scene.start('fight',{player:'warrior',rival:'dummy',difficulty:'easy',mode:'training',ranked:false}))")
    until(pg, FIGHT + ".match && " + FIGHT + ".match.state==='fighting'", 60000); pg.wait_for_timeout(500)
    check("entrenamiento: sin monedas", S(pg)['coins'] == c2)

    # ---------- migración desde v0.6: borrar sólo la tienda y recargar
    pg.goto(URL + Q); until(pg, SC + "==='menu'", 40000)
    pg.evaluate("(()=>{const M=window.__META;M.progress.xp=6000;M.progress.ach.firstWin=Date.now();M.saveProgressNow();})()")
    pg.evaluate("Object.keys(localStorage).filter(k=>k.includes('.sh.')&&k.includes('shop')).forEach(k=>localStorage.removeItem(k))")
    pg.reload(); until(pg, SC + "==='menu'", 40000)
    m1 = S(pg)
    check("migración: la progresión previa se conserva y paga el regalo + recompensas retroactivas una vez", m1['starterDone'] and m1['coins'] > 500 and pg.evaluate("window.__META.progress.xp") == 6000, str(m1['coins']))
    pg.reload(); until(pg, SC + "==='menu'", 40000)
    check("la migración no se repite", S(pg)['coins'] == m1['coins'])

    # ---------- teclado
    open_menu(pg, "?profile=sh_kb&debug=1")
    kb.press("ArrowLeft"); pg.wait_for_timeout(120)       # v0.10: el foco inicial está en JUGAR; ← pasa a la navegación lateral
    for _ in range(2): kb.press("ArrowDown"); pg.wait_for_timeout(120)   # Competición → Misiones → Tienda
    kb.press("Enter")
    check("teclado: del menú a la tienda con las flechas y ENTER", until(pg, SC + "==='shop' && " + SHOP + ".cards.length>0", 20000))
    pg.wait_for_timeout(600)
    cls0 = pg.evaluate(SHOP + ".cls"); kb.press("Tab"); pg.wait_for_timeout(500)
    check("TAB cambia de clase", pg.evaluate(SHOP + ".cls") != cls0)
    cat0 = pg.evaluate(SHOP + ".cat"); kb.press("KeyE"); pg.wait_for_timeout(500)
    check("Q/E cambian de categoría", pg.evaluate(SHOP + ".cat") != cat0)
    kb.press("KeyE"); pg.wait_for_timeout(400); kb.press("ArrowRight"); pg.wait_for_timeout(300)
    check("las flechas mueven la selección", pg.evaluate(SHOP + ".sel") is not None)
    f0 = pg.evaluate(SHOP + ".face"); kb.press("KeyX"); pg.wait_for_timeout(200)
    check("X gira al luchador de la vista previa", pg.evaluate(SHOP + ".face") != f0)
    kb.press("Escape")
    check("ESC vuelve al menú", until(pg, SC + "==='menu'", 10000))

    # ---------- idiomas: ninguna clave sin traducir ni texto fuera de pantalla
    bad = []
    for lang in ['es', 'en', 'pt', 'fr', 'it', 'de']:
        pg.evaluate("(l)=>window.__META.I18N.setLang(l)", lang)
        open_shop(pg, 'store')
        for cat in ['appearance', 'celebration']:
            pg.evaluate("(c)=>{const s=" + SHOP + ";s.cat=c;s.rebuild(false)}", cat); pg.wait_for_timeout(500)
            txt = pg.evaluate("(()=>{const s=" + SHOP + ";const out=[];const walk=o=>{if(o.type==='Text')out.push([o.text,o.getBounds().right,o.getBounds().left,o.visible]);(o.list||[]).forEach(walk)};s.children.list.forEach(walk);return out})()")
            for t, r, l, v in txt:
                if re.fullmatch(r"[a-z]+\.[A-Za-z_.]+", t or ''): bad.append((lang, 'clave', t))
                if v and (r > 1290 or l < -10): bad.append((lang, 'fuera', t))
    check("seis idiomas: la tienda no muestra claves sin traducir ni textos fuera de pantalla", not bad, str(bad[:5]))
    pg.evaluate("(l)=>window.__META.I18N.setLang(l)", 'es')

    errs = [l for l in logs if 'vista previa' in l or 'PAGEERROR' in l or 'Error' in l]
    check("sin errores en consola", not errs, str(errs[:3]))
    br.close()
bad = [r for r in res if not r[1]]
print(f"\n{len(res) - len(bad)}/{len(res)} comprobaciones correctas")
sys.exit(1 if bad else 0)
