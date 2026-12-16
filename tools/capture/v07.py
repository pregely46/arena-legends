"""Capturas reales de la v0.7 (tienda, guardarropa, recorrido de aceptación, las seis clases personalizadas en combate, espejos, resultados con monedas).
Uso: python3 -I tools/capture/v07.py <carpeta_salida> [ruta/index.html]   (build de producción; ?debug=1 sólo para preparar el estado)
Chrome con WebGL por software (sin GPU): sirve de evidencia visual, no de rendimiento."""
import os, sys
from playwright.sync_api import sync_playwright
OUT = sys.argv[1]; PATH = sys.argv[2] if len(sys.argv) > 2 else os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'dist', 'index.html')
URL = "file://" + os.path.abspath(PATH)
ARGS = ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist", "--enable-webgl", "--no-sandbox", "--autoplay-policy=no-user-gesture-required"]
SC = "(()=>{const s=window.__game.scene.getScenes(true);return s.length?s[0].scene.key:null})()"
SHOP = "window.__game.scene.getScene('shop')"; FIGHT = "window.__game.scene.getScene('fight')"
os.makedirs(OUT, exist_ok=True); os.makedirs(OUT + '/recorrido', exist_ok=True)
def until(pg, js, t=40000):
    w = 0
    while w < t:
        try:
            if pg.evaluate(js): return True
        except Exception: pass
        pg.wait_for_timeout(100); w += 100
    return False
def shot(pg, name): pg.screenshot(path=os.path.join(OUT, name)); print('captura', name)
def goto_shop(pg, mode, cls, cat, item=None):
    pg.evaluate("([m,c,k,i])=>window.__game.scene.getScenes(true).forEach(s=>s.scene.start('shop',{mode:m,cls:c,cat:k,item:i}))", [mode, cls, cat, item])
    until(pg, SC + "==='shop' && " + SHOP + ".cards.length>0"); until(pg, SHOP + ".artQueue.length===0 && !" + SHOP + ".artRun", 20000); pg.wait_for_timeout(1800)
def dialog_open(pg): return pg.evaluate(SHOP + ".children.list.some(o=>o.depth>=60000)")
with sync_playwright() as p:
    br = p.chromium.launch(executable_path="/usr/bin/google-chrome", args=ARGS)
    ctx = br.new_context(viewport={"width": 1280, "height": 720}, locale="es-AR")
    pg = ctx.new_page(); logs = []
    pg.on("pageerror", lambda e: logs.append("PAGEERROR " + str(e)))
    pg.on("console", lambda m: logs.append(m.text) if m.type == "error" and "GPU stall" not in m.text else None)
    mouse = pg.mouse
    # ===== recorrido de aceptación (Guerrero): perfil previo → saldo → tienda → vista previa → compra → inventario → equipar → combate → resultados → tienda → recarga
    pg.goto(URL + "?profile=acc&debug=1"); until(pg, SC + "==='menu'", 60000)
    # perfil previo (simula un jugador de v0.6 con progreso): 6000 XP y un logro
    pg.evaluate("(()=>{const M=window.__META;M.progress.xp=6000;M.progress.ach.firstWin=Date.now();M.saveProgressNow();})()")
    pg.evaluate("Object.keys(localStorage).filter(k=>k.includes('.acc.')&&k.includes('shop')).forEach(k=>localStorage.removeItem(k))")
    pg.reload(); until(pg, SC + "==='menu'", 60000); pg.wait_for_timeout(2500)
    shot(pg, 'recorrido/01_menu_progreso_previo_y_saldo.png')
    mouse.click(624, 554); until(pg, SC + "==='shop' && " + SHOP + ".cards.length>0"); pg.wait_for_timeout(2500)
    shot(pg, 'recorrido/02_tienda_destacados.png')
    mouse.click(100, 168); pg.wait_for_timeout(2500)
    pg.evaluate("(id)=>{const s=" + SHOP + ";s.select(window.__META.shopSvc.item(id),false)}", 'look_warrior_royal'); pg.wait_for_timeout(1500)
    shot(pg, 'recorrido/03_armadura_del_guerrero_vista_previa.png')
    mouse.click(1036, 652); until(pg, "window.__game.scene.getScene('shop').children.list.some(o=>o.depth>=60000)", 12000); pg.wait_for_timeout(500)
    shot(pg, 'recorrido/04_confirmar_compra.png')
    coins0 = pg.evaluate("window.__META.shop.coins")
    mouse.click(480, 430); pg.wait_for_timeout(900); shot(pg, 'recorrido/05_compra_realizada_y_monedas_descontadas.png')
    until(pg, "window.__game.scene.getScene('shop').children.list.some(o=>o.depth>=60000)", 12000); pg.wait_for_timeout(300)
    mouse.click(480, 430); pg.wait_for_timeout(900)   # equipar ahora
    # elegir otra espada (compra el arma dorada y la equipa)
    pg.evaluate("window.__META.shop.coins=Math.max(window.__META.shop.coins,600)")
    goto_shop(pg, 'store', 'warrior', 'weapon', 'wp_warrior_gold'); shot(pg, 'recorrido/06_otra_espada_vista_previa.png')
    pg.evaluate("(()=>{window.__META.shopSvc.buy('wp_warrior_gold','acc-w');window.__META.shopSvc.equip('warrior','wp_warrior_gold')})()")
    goto_shop(pg, 'inventory', 'warrior', 'appearance'); shot(pg, 'recorrido/07_guardarropa_inventario.png')
    pg.goto(URL + "?profile=acc&debug=1&scene=fight&p=warrior&r=mage&d=easy&arena=coliseum"); until(pg, FIGHT + ".match && " + FIGHT + ".match.state==='fighting'", 60000); pg.wait_for_timeout(2500)
    shot(pg, 'recorrido/08_combate_con_equipamiento.png')
    c0 = pg.evaluate("window.__META.shop.coins")
    pg.evaluate("(()=>{" + FIGHT + ".runner.ais[1]=null;const m=" + FIGHT + ".match,f=m.fighters;f[0].x=f[0].px=500;f[0].y=f[0].py=370;f[1].x=f[1].px=565;f[1].y=f[1].py=370;f[1].hp=20;f[0].locked=true;})()")
    pg.keyboard.down("ArrowRight"); pg.wait_for_timeout(120); pg.keyboard.up("ArrowRight"); pg.keyboard.down("KeyA"); until(pg, FIGHT + ".match.state==='ended'", 8000); pg.keyboard.up("KeyA")
    until(pg, SC + "==='results'", 15000); pg.wait_for_timeout(5000); shot(pg, 'recorrido/09_resultados_monedas_y_xp.png')
    c1 = pg.evaluate("window.__META.shop.coins"); print('monedas antes/después de la partida:', c0, c1)
    goto_shop(pg, 'store', 'warrior', 'appearance'); shot(pg, 'recorrido/10_vuelta_a_la_tienda_saldo_actualizado.png')
    pg.reload(); until(pg, SC + "==='menu'", 60000); pg.wait_for_timeout(2500)
    st = pg.evaluate("JSON.parse(JSON.stringify(window.__META.shop))")
    print('tras recargar:', st['coins'], st['owned'], st['equip']['warrior']); shot(pg, 'recorrido/11_tras_recargar_todo_guardado.png')
    # ===== tienda: categorías y casos
    pg.goto(URL + "?profile=cap&debug=1"); until(pg, SC + "==='menu'", 60000); pg.wait_for_timeout(1500)
    shot(pg, 'menu_con_tienda.png')
    pg.evaluate("window.__META.shop.coins=1000")
    for cls, cat, name, item in [('warrior', 'featured', 'tienda_destacados', None), ('mage', 'appearance', 'tienda_apariencias_mago', 'look_mage_glacial'), ('archer', 'weapon', 'tienda_armas_arquero', 'wp_archer_xbow'), ('barbarian', 'equipment', 'tienda_equipamiento_barbaro', 'eq_barbarian_cape_gold'),
                                 ('rogue', 'effect', 'tienda_efectos_visuales', 'cs_rg_thorns'), ('assassin', 'celebration', 'tienda_celebraciones', 'cs_fx_confetti'), ('warrior', 'avatar', 'tienda_avatares', None), ('warrior', 'frame', 'tienda_marcos', None), ('warrior', 'title', 'tienda_titulos', None)]:
        goto_shop(pg, 'store', cls, cat, item); shot(pg, name + '.png')
    # fondos insuficientes
    goto_shop(pg, 'store', 'warrior', 'appearance', 'look_warrior_golden'); shot(pg, 'tienda_fondos_insuficientes.png')
    # guardarropa con las seis clases personalizadas (compra + equipa)
    SET = {'warrior': ('look_warrior_golden', 'wp_warrior_axe', None), 'mage': ('look_mage_pyro', 'wp_mage_wand', None), 'assassin': ('look_assassin_crimson', 'wp_assassin_sword', None),
           'archer': ('look_archer_winter', 'wp_archer_xbow', None), 'barbarian': ('look_barbarian_warlord', 'wp_barbarian_greatsword', None), 'rogue': ('look_rogue_venom', 'wp_rogue_jade', None)}
    pg.evaluate("""(S)=>{const M=window.__META;M.shop.coins=99999;for(const [c,[l,w]] of Object.entries(S)){M.shopSvc.buy(l,'cap-l-'+c);M.shopSvc.buy(w,'cap-w-'+c);M.shopSvc.equip(c,l);M.shopSvc.equip(c,w)}}""", SET)
    for cls in SET:
        goto_shop(pg, 'inventory', cls, 'appearance'); shot(pg, f'guardarropa_{cls}.png')
    pg.evaluate("window.__META.shop.coins=300"); goto_shop(pg, 'store', 'warrior', 'appearance', 'look_warrior_royal')
    mouse.click(1036, 652); until(pg, SHOP + ".children.list.some(o=>o.depth>=60000)", 12000); pg.wait_for_timeout(500); shot(pg, 'tienda_fondos_insuficientes_aviso.png')
    # ===== las seis clases personalizadas en combate (contra una clase distinta)
    RIV = {'warrior': 'mage', 'mage': 'rogue', 'assassin': 'archer', 'archer': 'barbarian', 'barbarian': 'assassin', 'rogue': 'warrior'}
    for cls, riv in RIV.items():
        pg.evaluate("(a)=>window.__game.scene.getScenes(true).forEach(s=>s.scene.start('fight',{player:a[0],rival:a[1],difficulty:'easy',mode:'duel',ranked:false}))", [cls, riv])
        until(pg, FIGHT + ".match && " + FIGHT + ".match.state==='fighting'", 60000); pg.wait_for_timeout(2200)
        pg.evaluate("(()=>{const f=" + FIGHT + ".match.fighters;f[0].x=f[0].px=560;f[0].y=f[0].py=380;f[1].x=f[1].px=720;f[1].y=f[1].py=380;})()"); pg.wait_for_timeout(900)
        shot(pg, f'combate_{cls}_personalizado.png')
    # espejos con apariencia propia contra la clásica y contra otra apariencia
    for cls in ('warrior', 'mage', 'archer'):
        pg.evaluate("(c)=>window.__game.scene.getScenes(true).forEach(s=>s.scene.start('fight',{player:c,rival:c,difficulty:'easy',mode:'duel',ranked:false}))", cls)
        until(pg, FIGHT + ".match && " + FIGHT + ".match.state==='fighting'", 60000); pg.wait_for_timeout(2200)
        pg.evaluate("(()=>{const f=" + FIGHT + ".match.fighters;f[0].x=f[0].px=560;f[0].y=f[0].py=380;f[1].x=f[1].px=720;f[1].y=f[1].py=380;})()"); pg.wait_for_timeout(900)
        shot(pg, f'combate_espejo_{cls}.png')
    br.close()
    print('errores de consola:', logs[:5])
