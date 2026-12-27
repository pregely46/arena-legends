"""Prueba de navegador de los sprites 3D de 8 direcciones (v0.4): carga de atlas, 8 direcciones, anclajes, sincronía de impacto,
interrupciones, orientación con teclado real, el cursor no cambia la orientación, estabilidad al reiniciar.
Uso: python3 -I tests/browser/sprites.py [ruta/index.html]   (necesita una compilación --dev para exponer window.__ATLAS)"""
import sys, json, os, io
from playwright.sync_api import sync_playwright
from PIL import Image
ROOT = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..'))
PATH = sys.argv[1] if len(sys.argv) > 1 else ROOT + '/dist/index.html'
URL = "file://" + PATH
res = []
def check(name, ok, info=''):
    res.append(bool(ok)); print(('OK   ' if ok else 'FALLA'), name, info)
ARGS = ["--use-angle=swiftshader","--enable-unsafe-swiftshader","--ignore-gpu-blocklist","--enable-webgl","--no-sandbox","--autoplay-policy=no-user-gesture-required"]
FIGHTING = "(()=>{const f=window.__arena;return !!(f&&f.match&&f.match.state==='fighting'&&f.scene.isActive())})()"
def until(pg, js, timeout=60000):
    w = 0
    while w < timeout:
        try:
            if pg.evaluate(js): return True
        except Exception: pass
        pg.wait_for_timeout(100); w += 100
    return False

# ---------------- 1. archivos generados (sin navegador): manifiesto, atlas, anclajes
for cls, anims in (('warrior', ['idle','run','basic','heavy','charge','bash','guard','fury','dodge','hurt','stun','death','victory']),
                   ('mage', ['idle','run','basic','fireball','blink','nova','barrier','storm','dodge','hurt','stun','death','victory'])):
    d = f"{ROOT}/assets/sprites/{cls}"
    m = json.load(open(d + '/manifest.json'))
    check(f"{cls}: tiene todas las animaciones necesarias", all(a in m['anims'] for a in anims), str([a for a in anims if a not in m['anims']]))
    miss = [f"{a}/{k}/{i}" for a in anims for k in range(8) for i in range(m['anims'][a]['frames']) if f"{a}/{k}/{i}" not in m['frames']]
    check(f"{cls}: cada animación tiene sus 8 direcciones completas (sin espejos)", not miss, str(miss[:3]))
    ims = [Image.open(f"{d}/{a}") for a in m['atlases']]
    bad = [k for k, f in m['frames'].items() if f[1] + f[3] > ims[f[0]].width or f[2] + f[4] > ims[f[0]].height]
    check(f"{cls}: todos los cuadros caben dentro de su atlas", not bad, str(bad[:3]))
    check(f"{cls}: atlas de hasta 2048 px (compatibles con móviles)", all(max(i.size) <= 2048 for i in ims), str([i.size for i in ims]))
    # unicidad: las 8 direcciones del reposo no pueden ser iguales entre sí
    def crop(k):
        f = m['frames'][k]; return ims[f[0]].convert('RGBA').crop((f[1], f[2], f[1] + f[3], f[2] + f[4])).tobytes()
    check(f"{cls}: las 8 direcciones de reposo son imágenes distintas", len({crop(f'idle/{k}/0') for k in range(8)}) == 8)
    # anclaje: en reposo, los pies no se mueven más de unos píxeles entre cuadros (sin saltos)
    S = m['scale']; ay = m['anchor'][1] * S
    for k in (2, 4):
        feet = []
        for i in range(m['anims']['idle']['frames']):
            f = m['frames'][f'idle/{k}/{i}']; feet.append(f[6] + f[4] - ay)
        check(f"{cls}: anclaje de los pies estable en reposo (dirección {k})", max(feet) - min(feet) <= 6, f"{min(feet):.1f}..{max(feet):.1f}")
    # el impacto de cada ataque está dentro de la animación
    ok = all((v['hitFrame'] is None) or 0 <= v['hitFrame'] < v['frames'] for v in m['anims'].values())
    check(f"{cls}: fotograma de impacto válido en todas las animaciones", ok)
    tot = sum(os.path.getsize(f"{d}/{a}") for a in m['atlases'])
    check(f"{cls}: atlas livianos en disco", tot < 3.2e6, f"{tot/1024:.0f} KB; memoria de textura {sum(i.width*i.height*4 for i in ims)/1048576:.0f} MB")

# ---------------- 2. en el navegador
with sync_playwright() as p:
    b = p.chromium.launch(executable_path="/usr/bin/google-chrome", args=ARGS)
    logs = []
    pg = b.new_context(viewport={"width": 1280, "height": 720}, locale="es-AR").new_page()
    pg.on("pageerror", lambda e: logs.append(str(e)))
    pg.on("console", lambda m: logs.append(m.text) if m.type == "error" and "GPU stall" not in m.text else None)
    pg.goto(URL + "?profile=sp&debug=1&scene=fight&mode=training&p=warrior&r=dummy")
    check("el combate carga con los sprites 3D", until(pg, FIGHTING))
    check("paquetes de sprites registrados (Guerrero y Mago)", pg.evaluate("window.__ATLAS.loadedPackIds().sort().join()") == "mage,warrior")
    check("la skin del jugador es la de sprites de 8 direcciones", pg.evaluate("window.__arena.views[0].debug&&'dir' in window.__arena.views[0].debug"))
    # --- 8 direcciones y ángulos
    r = pg.evaluate("""(()=>{const A=window.__ATLAS;const out=[];
      const ang=[-90,-45,0,45,90,135,180,-135];
      for(let i=0;i<8;i++) out.push(A.dirIndex(ang[i]*Math.PI/180));
      return out})()""")
    check("N,NE,E,SE,S,SO,O,NO ↔ índices 0..7", r == list(range(8)), str(r))
    base = "{x:640,y:370,face:%s,vx:0,vy:0,stun:false,root:false,slow:false,guard:false,shieldFrac:0,dashing:false,rolling:false,castSlot:%s,castFx:null,castProgress:%s,zonePending:false,lastHitAgo:99,dead:false,victory:false,ended:false,hpFrac:1}"
    def upd(skin, face='0', slot='null', prog='0', dt=0.016, extra=''):
        return pg.evaluate(f"(()=>{{const s={skin};const st=Object.assign({base % (face, slot, prog)},{{{extra}}});s.update(st,{dt},true);return JSON.stringify(s.debug)}})()")
    mk = lambda cls: f"window.__SKIN.createSkin(window.__game.scene.getScene('fight'),'{cls}',0)"
    pg.evaluate(f"window.__t={{w:{mk('warrior')},m:{mk('mage')}}}")
    for cls in ('w', 'm'):
        sk = f"window.__t.{cls}"
        dirs = []
        for a in [-90, -45, 0, 45, 90, 135, 180, -135]:
            d = json.loads(upd(sk, face=f"{a}*Math.PI/180"))
            dirs.append(d['dir'])
        check(f"{'Guerrero' if cls=='w' else 'Mago'}: mira a las 8 direcciones según la simulación", dirs == list(range(8)), str(dirs))
        # el nombre del cuadro mostrado corresponde a la dirección
        nm = pg.evaluate(f"{sk}.spr.frame.name")
        check(f"{'Guerrero' if cls=='w' else 'Mago'}: el cuadro mostrado es de la dirección activa", f"/{dirs[-1]}/" in nm, nm)
    # --- sincronía de impacto: progreso 1.0 de la preparación = cuadro de impacto
    A = {c: json.load(open(f"{ROOT}/assets/sprites/{n}/manifest.json"))['anims'] for c, n in (('w', 'warrior'), ('m', 'mage'))}
    for cls, slot, anim in (('w','a1','heavy'),('w','basic','basic'),('w','ult','fury'),('m','a1','fireball'),('m','a3','nova'),('m','ult','storm'),('m','basic','basic')):
        sk = f"window.__t.{cls}"
        upd(sk, slot="null"); d0 = json.loads(upd(sk, slot=f"'{slot}'", prog='0')); d1 = json.loads(upd(sk, slot=f"'{slot}'", prog='1'))
        hit = A[cls][anim]['hitFrame']
        check(f"{cls}/{slot}: la preparación empieza en el cuadro 0 y termina exactamente en el cuadro de impacto ({hit})", d0['anim'] == anim and d0['frame'] == 0 and d1['frame'] == hit, f"{d0['frame']}→{d1['frame']}")
        # después del impacto: se reproduce la recuperación, siempre hacia adelante y sin repetir el cuadro de impacto
        pg.evaluate(f"{sk}.triggerAction('{slot}',0.3)")
        seq = [json.loads(upd(sk, dt=0.05)) for _ in range(8)]
        att = [x['frame'] for x in seq if x['anim'] == anim]
        ok = len(att) >= 5 and att[0] > hit - 1 and all(b2 >= a2 for a2, b2 in zip(att, att[1:])) and att[-1] >= A[cls][anim]['frames'] - 2 and seq[-1]['anim'] in ('idle', 'run')
        check(f"{cls}/{slot}: la recuperación avanza sin retroceder, llega al final y vuelve al reposo", ok, str([(x['anim'][:4], x['frame']) for x in seq]))
        upd(sk, dt=1.0)
    # --- interrupciones: aturdimiento, muerte, victoria, esquiva
    sk = "window.__t.w"
    pg.evaluate(f"{sk}.triggerAction('a1',0.4)")
    d = json.loads(upd(sk, extra="stun:true"))
    check("aturdir corta cualquier animación de ataque", d['anim'] == 'stun', str(d))
    upd(sk, extra="dead:true,ended:true", dt=0.016)
    d = json.loads(upd(sk, extra="dead:true,ended:true", dt=3.0))
    check("la muerte muestra la animación de derrota y mantiene el último cuadro", d['anim'] == 'death' and d['frame'] == A['w']['death']['frames'] - 1, str(d))
    pg.evaluate("window.__t.w2=" + mk('warrior'))
    d = json.loads(upd("window.__t.w2", extra="victory:true,ended:true"))
    check("la victoria muestra su animación", d['anim'] == 'victory', str(d))
    d = json.loads(upd("window.__t.w2", extra="rolling:true,ended:false,victory:false"))
    check("la esquiva usa su animación", d['anim'] == 'dodge', str(d))
    d = json.loads(upd("window.__t.m", extra="guard:false", slot="null"))
    # --- anclaje: la posición en pantalla coincide con la de la simulación (los pies están en (x,y))
    pg.evaluate("window.__t.w.update(Object.assign(%s,{x:500,y:400}),0.016,true)" % (base % ('0', 'null', '0')))
    pos = pg.evaluate("[window.__t.w.spr.x,window.__t.w.spr.y]")
    check("el sprite se coloca exactamente en la posición de la simulación", pos == [500, 400], str(pos))
    # --- no se corre de espaldas en control libre (ratón/IA): corriendo mira hacia donde se mueve
    d = json.loads(upd("window.__t.m", face="Math.PI", extra="vx:200,vy:0", dt=0.2))
    d = json.loads(upd("window.__t.m", face="Math.PI", extra="vx:200,vy:0", dt=0.2))
    check("si se mueve hacia el este con la puntería al oeste, corre mirando al este (no de espaldas)", d['anim'] == 'run' and d['dir'] == 2, str(d))
    for k in ('w', 'w2', 'm'): pg.evaluate(f"window.__t.{k}.destroy()")
    # --- orientación con el teclado real (sin tocar estado)
    pg.reload(); until(pg, FIGHTING); pg.wait_for_timeout(600)
    def dirnow(): return pg.evaluate("window.__arena.views[0].debug.dir")
    seq = [(['ArrowRight'], 2), (['ArrowLeft'], 6), (['ArrowUp'], 0), (['ArrowDown'], 4), (['ArrowRight', 'ArrowDown'], 3), (['ArrowLeft', 'ArrowUp'], 7), (['ArrowRight', 'ArrowUp'], 1), (['ArrowLeft', 'ArrowDown'], 5)]
    got = []
    for keys, want in seq:
        for k in keys: pg.keyboard.down(k)
        pg.wait_for_timeout(700); got.append((dirnow(), want, pg.evaluate("window.__arena.views[0].debug.anim")))
        for k in keys: pg.keyboard.up(k)
        pg.wait_for_timeout(250)
    check("teclado: las 8 direcciones de movimiento orientan al personaje correctamente", all(g[0] == g[1] for g in got), str(got))
    check("teclado: corriendo usa la animación de carrera", all(g[2] == 'run' for g in got))
    # al soltar mantiene la última orientación
    pg.keyboard.down('ArrowLeft'); pg.keyboard.down('ArrowUp'); pg.wait_for_timeout(600); pg.keyboard.up('ArrowLeft'); pg.keyboard.up('ArrowUp'); pg.wait_for_timeout(900)
    check("al detenerse mantiene la última orientación (NO) y pasa a reposo", dirnow() == 7 and pg.evaluate("window.__arena.views[0].debug.anim") == 'idle', f"dir={dirnow()}")
    # el cursor no cambia la orientación en modo teclado
    pg.mouse.move(100, 100); pg.wait_for_timeout(300); a1 = dirnow(); pg.mouse.move(1100, 600); pg.wait_for_timeout(300); a2 = dirnow()
    check("el cursor del ratón no altera la orientación en modo teclado", a1 == a2 == 7, f"{a1},{a2}")
    # --- estabilidad: reiniciar el combate varias veces no acumula texturas ni skins
    # v0.10: el arte externo («art:*») y las cachés por combinación de equipo de «results» («portL_*», «px_*», reutilizadas, no crecen por reinicio) se miden aparte; el arte es una caché LRU con tope propio (fondos 3, héroes 5, ítems 28, retratos 8); se mide aparte, abajo
    NOART = "Object.keys(window.__game.textures.list).filter(k=>!k.startsWith('art:')&&!/^(portL_|px_)/.test(k)).length"
    n0 = pg.evaluate(NOART)
    for i in range(5):
        for pl, rv in (('mage', 'warrior'), ('warrior', 'mage')):
            pg.evaluate("window.__m0=window.__game.scene.getScene('fight').match;window.__game.scene.getScene('fight').scene.restart({player:'%s',rival:'%s',difficulty:'easy',mode:'duel'})" % (pl, rv))
            # el reinicio es asíncrono: se mide con la partida NUEVA ya creada (estado estable), no a mitad de la transición
            until(pg, "(()=>{const f=window.__game.scene.getScene('fight');return !!(f.match&&f.match!==window.__m0)})()", 30000); pg.wait_for_timeout(600)
    # si durante el bucle (lento sin GPU) la partida terminó sola por KO, se abrió «results» a propósito: no es parte de lo que se mide
    pg.evaluate("window.__game.scene.getScene('results').scene.isActive()&&window.__game.scene.stop('results')"); pg.wait_for_timeout(300)
    n1 = pg.evaluate(NOART)
    check("reiniciar 10 veces no acumula texturas", n1 <= n0 + 2, f"{n0}→{n1}")
    nart = pg.evaluate("Object.keys(window.__game.textures.list).filter(k=>/^art:(bg|hero|item):/.test(k)).length")
    check("el arte externo diferido respeta el tope de su caché (3+5+28 como máximo)", nart <= 36, str(nart))
    check("sin errores de consola", not logs, str(logs[:3]))
    b.close()
print(f"\n{sum(res)}/{len(res)} comprobaciones correctas"); sys.exit(0 if all(res) else 1)
