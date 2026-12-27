"""Piloto de música, animación y sonido de combate (v0.10.1-piloto). Sobre la compilación AISLADA `node scripts/build.cjs --pilot` (dist-piloto/index.html).
Verificación INSTRUMENTAL (navegador + medición): NO hay parlantes ni oídos, así que no prueba cómo suena ni cómo se siente.
Cubre: selector Original/Piloto; variantes A/B/C sin repetición inmediata y con animaciones distintas; un sonido por evento confirmado (sin duplicados);
paridad de la simulación Original vs Piloto (mismos eventos y daño con las mismas entradas); Música 0 deja los efectos; Efectos 0 deja la música;
una sola instancia de la pista tras revancha y volver al menú; unión del bucle; latencia al entrar; niveles; presupuesto de voces; sin errores.
Uso: python3 -I tests/browser/piloto.py [ruta/index.html]"""
import os, sys, json, math
from playwright.sync_api import sync_playwright
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..')
PATH = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, 'dist-piloto', 'index.html')
URL = "file://" + os.path.abspath(PATH)
ARGS = ["--use-angle=swiftshader","--enable-unsafe-swiftshader","--ignore-gpu-blocklist","--enable-webgl","--no-sandbox","--autoplay-policy=no-user-gesture-required"]
res = []; logs = []
def check(n, ok, i=''): res.append(bool(ok)); print('OK   ' if ok else 'FALLA', n, i)
def until(pg, js, t=60000):
    w = 0
    while w < t:
        try:
            if pg.evaluate(js): return True
        except Exception: pass
        pg.wait_for_timeout(150); w += 150
    return False
FIGHT = "window.__arena&&window.__arena.match&&window.__arena.match.state==='fighting'"
Q = "?debug=1&profile=pil&scene=fight&p=warrior&r=archer&d=easy&arena=coliseum&pseed=7"
# cuenta cuántas instancias de la pista larga suenan a la vez (se engancha a start/stop antes de que cargue la página)
INIT = """(()=>{ window.__long={live:0,max:0,starts:0}; const P=AudioBufferSourceNode.prototype, s0=P.start, e0=P.stop;
  P.start=function(...a){ if(this.buffer&&this.buffer.duration>20&&!this.__c){this.__c=1; __long.live++; __long.starts++; __long.max=Math.max(__long.max,__long.live); this.addEventListener('ended',()=>{__long.live--;});} return s0.apply(this,a); }; })();"""
TAP = """(name)=>{ const a=window.__audio, c=a.ctx; const node = name==='out'? a.outNode : a[name]; const sp=c.createScriptProcessor(4096,2,2); const st={n:0,sq:0,pk:0,cl:0};
  sp.onaudioprocess=e=>{ const d=e.inputBuffer.getChannelData(0); for(let i=0;i<d.length;i++){const v=d[i]; st.sq+=v*v; st.n++; const m=Math.abs(v); if(m>st.pk)st.pk=m; if(m>=0.999)st.cl++;} };
  node.connect(sp); sp.connect(c.destination); (window.__taps=window.__taps||{})[name]={sp,node,st}; }"""
UNTAP = """(name)=>{ const t=window.__taps[name]; t.node.disconnect(t.sp); t.sp.disconnect(); const s=t.st; delete window.__taps[name]; return {rms:Math.sqrt(s.sq/Math.max(1,s.n)), pk:s.pk, cl:s.cl, n:s.n}; }"""
def db(x): return 20 * math.log10(max(x, 1e-9))
with sync_playwright() as p:
    b = p.chromium.launch(executable_path="/usr/bin/google-chrome", args=ARGS)
    def page(q=Q, settings=None, rnd=False):
        ctx = b.new_context(viewport={"width": 1280, "height": 720}, locale="es-AR")
        ctx.add_init_script(INIT)
        if settings: ctx.add_init_script("localStorage.setItem('arenaLegends.test.pil.settings.v1', %s)" % json.dumps(json.dumps(settings)))
        if rnd: ctx.add_init_script("(()=>{let a=12345;Math.random=()=>{a=(a+0x6D2B79F5)>>>0;let t=a;t=Math.imul(t^(t>>>15),t|1);t^=t+Math.imul(t^(t>>>7),t|61);return((t^(t>>>14))>>>0)/4294967296;};})();")
        pg = ctx.new_page()
        pg.on("pageerror", lambda e: logs.append('PAGEERROR ' + str(e)[:200]))
        pg.on("console", lambda m: logs.append(m.text[:200]) if m.type in ("error", "warning") and "GPU stall" not in m.text and "ScriptProcessorNode" not in m.text else None)
        pg.goto(URL + q)
        return ctx, pg

    # ------------------------------------------------------------ selector
    ctx, pg = page("?debug=1&profile=pil")
    check("el selector aparece al abrir (escena pilot)", until(pg, "window.__game&&window.__game.scene.isActive('pilot')", 90000))
    pg.wait_for_timeout(600)
    check("la etiqueta de modo está oculta en el selector", pg.evaluate("getComputedStyle(document.getElementById('pilotChip')).display")=='none')
    pg.mouse.click(380, 250); pg.wait_for_timeout(200); pg.mouse.click(640, 570)       # ORIGINAL + COMBATIR
    check("Original: arranca Guerrero vs Arquero en el Coliseo", until(pg, FIGHT, 120000) and pg.evaluate("(()=>{const d=window.__arena.data0;return d.player==='warrior'&&d.rival==='archer'&&d.arena==='coliseum'})()"))
    check("Original: sin controlador del piloto y sin modo piloto en el audio", pg.evaluate("window.__arena.pilotFx===null && window.__audio.pilotMode===false"))
    pg.mouse.click(600, 400); pg.wait_for_timeout(800)
    check("Original: suena la música de combate de siempre y no hay pista del piloto", pg.evaluate("(()=>{const a=window.__audio,t=a.tracks.combat; return (a.musicOn===true || (t&&!t.el.paused)) && window.__long.starts===0})()"), str(pg.evaluate("[window.__audio.musicOn, !!window.__audio.tracks.combat && !window.__audio.tracks.combat.el.paused, window.__long]")))
    check("la etiqueta de modo se ve en combate", pg.evaluate("getComputedStyle(document.getElementById('pilotChip')).display")=='block' and 'ORIGINAL' in pg.evaluate("document.getElementById('pilotChip').textContent"))
    diff_o = pg.evaluate("window.__arena.data0.difficulty")
    pg.click('#pilotChip'); check("la etiqueta vuelve al selector", until(pg, "window.__game.scene.isActive('pilot')", 8000))
    pg.mouse.click(900, 250); pg.wait_for_timeout(200); pg.mouse.click(640, 570)       # PILOTO + COMBATIR
    check("Piloto: mismo combate (mismos luchadores, arena y dificultad)", until(pg, FIGHT, 120000) and pg.evaluate("(()=>{const d=window.__arena.data0;return d.player==='warrior'&&d.rival==='archer'&&d.arena==='coliseum'})()") and pg.evaluate("window.__arena.data0.difficulty")==diff_o, diff_o)
    pg.mouse.click(600, 400); pg.wait_for_timeout(1500)
    check("Piloto: hay controlador y modo piloto activo", pg.evaluate("window.__arena.pilotFx!==null && window.__audio.pilotMode===true"))
    S = pg.evaluate("window.__audio.pilotStats")
    check("Piloto: la pista candidata suena (una instancia) y la música sintetizada se apaga", S['starts']==1 and S['live']==1 and pg.evaluate("window.__audio.musicOn===false && window.__long.live===1"), json.dumps(S))
    check("Piloto: la música de combate de siempre NO suena a la vez (ni la sintetizada)", until(pg, "(()=>{const a=window.__audio,t=a.tracks.combat; return a.musicOn===false && (!t || t.el.paused)})()", 6000))
    check("Pista decodificada completa: 25,6 s exactos y bucle sobre todo el material", abs(S['frames']/S['rate']-25.6)<0.002 and abs(S['loopEnd']-25.6)<0.002, f"{S['frames']} muestras a {S['rate']} Hz; loopEnd {S['loopEnd']}")
    check("Latencia al entrar: la pista arranca sin esperar decodificación (<100 ms desde que combate la pide)", 0 <= S['startMs'] < 100, f"inicio {S['startMs']} ms; decodificación {S['decodeMs']} ms (en paralelo con la carga)")
    # unión del bucle sobre el buffer YA decodificado por el navegador
    J = pg.evaluate("""(()=>{ const b=window.__audio.pilotBuf; const out=[]; for(let c=0;c<b.numberOfChannels;c++){ const d=b.getChannelData(c); const jump=Math.abs(d[0]-d[d.length-1]); const diffs=[]; for(let i=1;i<d.length;i+=7)diffs.push(Math.abs(d[i]-d[i-1])); diffs.sort((x,y)=>x-y); out.push({jump, med:diffs[diffs.length>>1], p99:diffs[Math.floor(diffs.length*0.99)], max:diffs[diffs.length-1]}); } return out; })()""")
    check("Unión del bucle sin salto audible (salto final→inicio ≤ p99 de la diferencia normal)", all(j['jump'] <= max(j['p99'], 1e-3) for j in J), json.dumps([{k: round(v,5) for k,v in j.items()} for j in J]))

    # ------------------------------------------------------------ variantes y eventos
    ST0 = pg.evaluate("(()=>{window.__arena.pilotFx.log.length=0; return JSON.parse(JSON.stringify(window.__audio.pilot().stats.byKind))})()")   # atómico: sin carreras entre registro y contadores
    pg.evaluate("window.__taps={}"); pg.evaluate(TAP, 'sfxBus'); pg.evaluate(TAP, 'musicBus')
    seen = {0: set(), 1: set()}; anims = {0: set(), 1: set()}; pvs = {0: set(), 1: set()}
    for k in range(70):
        pg.evaluate("window.__arena.pressSlot('basic')")
        for _ in range(5):
            pg.wait_for_timeout(95)
            d = pg.evaluate("window.__arena.views.map(v=>v.debug)")
            for w in (0, 1):
                if d[w].get('pv') is not None: pvs[w].add(d[w]['pv']); anims[w].add(d[w]['anim'])
    sfx = pg.evaluate(UNTAP, 'sfxBus'); mus = pg.evaluate(UNTAP, 'musicBus')
    LOG, ST = pg.evaluate("(()=>[JSON.parse(JSON.stringify(window.__arena.pilotFx.log)), JSON.parse(JSON.stringify(window.__audio.pilot().stats))])()")
    picks = {0: [], 1: []}
    for e in LOG:
        if e['k'] == 'pick': picks[e['who']].append(e['v'])
    for w, nm in ((0, 'Guerrero'), (1, 'Arquero')):
        seq = picks[w]
        check(f"{nm}: las tres variantes A/B/C aparecen ({len(seq)} ataques)", set(seq) == {0, 1, 2}, str(seq[:16]))
        check(f"{nm}: nunca la misma variante dos veces seguidas", all(seq[i] != seq[i+1] for i in range(len(seq)-1)))
        check(f"{nm}: el gesto visible usa tres animaciones distintas del atlas", len(anims[w]) >= 3 and len(pvs[w]) == 3, f"{sorted(anims[w])}")
    check("Guerrero usa basic/bash/heavy y Arquero basic/snare/pierce como gesto", {'basic','bash','heavy'} <= anims[0] and {'basic','snare','pierce'} <= anims[1])
    bk = ST['byKind']; cnt = lambda pre: sum(v - ST0.get(k, 0) for k, v in bk.items() if k.startswith(pre))
    nsw = sum(1 for e in LOG if e['k'] in ('swing+', 'swing-')); nshot = sum(1 for e in LOG if e['k'] == 'shot'); nhit = sum(1 for e in LOG if e['k'] in ('hit', 'block')); nst = sum(1 for e in LOG if e['k'] == 'stone')
    check("un sonido de tajo por cada tajo confirmado (sin duplicados)", cnt('wSwing') == nsw and nsw > 5, f"{cnt('wSwing')} sonidos / {nsw} eventos")
    check("un sonido de suelta por cada flecha disparada", cnt('aRel') == nshot and nshot > 10, f"{cnt('aRel')} / {nshot}")
    check("un sonido de impacto/guardia por cada golpe confirmado", cnt('wHit') + cnt('aHit') + cnt('block') == nhit, f"{cnt('wHit')}+{cnt('aHit')}+{cnt('block')} / {nhit}")
    check("flecha contra columna/muro: sonido de material y SIN reacción del rival (cada 'stone' no genera 'hit' ni 'react' en su instante)",
          nst > 0 and cnt('aStone') == nst and not any(e['k'] in ('hit', 'react', 'block') and any(s['k'] == 'stone' and abs(s['t'] - e['t']) < 1e-6 for s in LOG) for e in LOG), f"{nst} choques")
    check("todas las flechas cortan su silbido al acabar el vuelo", pg.evaluate("window.__audio.pilot().stats.whistleLive") == 0, f"silbidos iniciados {ST['whistleStarts']}")
    reacts = [e for e in LOG if e['k'] == 'react']
    hitev = [e for e in LOG if e['k'] == 'hitev']
    ok_gap = True
    for w in (0, 1):
        ts = [e['t'] for e in reacts if e['who'] == w]; ok_gap &= all(ts[i+1] - ts[i] >= 1.5 - 1e-9 for i in range(len(ts)-1))
    check("reacciones: mínimo 1,5 s entre dos del mismo luchador y sólo tras un golpe válido", ok_gap and all(any(h['t'] == r['t'] and h['id'] == r['who'] for h in hitev) for r in reacts), f"{len(reacts)} reacciones / {len(hitev)} golpes con daño")
    print("   proporción reacciones/golpes con daño (espera ≈20 % menos los frenados por la pausa de 1,5 s):", f"{len(reacts)}/{len(hitev)}")
    check("presupuesto de voces: nunca más de 20 sostenidas, ninguna descartada en combate normal", ST['maxLive'] <= 20 and ST['dropped'] == 0, f"max {ST['maxLive']}, descartadas {ST['dropped']}")
    # niveles medidos en el bus (instrumental)
    check("bus de efectos con margen antes del compresor general (pico < +6 dBFS en coma flotante; el recorte real se mide a la salida)", sfx['pk'] < 2.0, f"pico {sfx['pk']:.2f} ({db(sfx['pk']):.1f} dBFS), RMS {db(sfx['rms']):.1f} dBFS")
    check("la música queda por debajo de los efectos (RMS de música ≥ 8 dB bajo el pico de efectos)", db(mus['rms']) <= db(sfx['pk']) - 8, f"música RMS {db(mus['rms']):.1f} dBFS; efectos pico {db(sfx['pk']):.1f} dBFS")
    pg.evaluate("window.__taps={}"); pg.evaluate(TAP, 'out')
    for k in range(25): pg.evaluate("window.__arena.pressSlot('basic')"); pg.wait_for_timeout(260)
    o = pg.evaluate(UNTAP, 'out')
    check("salida final (tras el compresor): sin recorte", o['cl'] == 0, f"pico {db(o['pk']):.1f} dBFS, RMS {db(o['rms']):.1f} dBFS")

    # ------------------------------------------------------------ revancha, menú, una sola instancia
    for i in range(3):
        pg.evaluate("(()=>{const a=window.__arena; a.scene.restart({...a.data0, matchId: undefined});})()"); pg.wait_for_timeout(300)
        until(pg, FIGHT, 90000); pg.wait_for_timeout(700)
    L = pg.evaluate("window.__long"); S = pg.evaluate("window.__audio.pilotStats")
    check("3 revanchas seguidas: nunca dos copias de la pista a la vez", L['max'] == 1 and L['live'] == 1 and S['maxLive'] == 1, f"{json.dumps(L)} {json.dumps(S)}")
    pg.evaluate("window.__game.scene.getScene('fight').scene.start('menu')")
    check("volver al menú: la pista se apaga y no queda ninguna viva", until(pg, "window.__long.live===0 && window.__audio.pilotStats.live===0", 6000), json.dumps(pg.evaluate("window.__long")))
    pg.evaluate("window.__game.scene.start('fight',{player:'warrior',rival:'archer',difficulty:'easy',mode:'duel',arena:'coliseum'})")
    until(pg, FIGHT, 90000); pg.wait_for_timeout(800)
    L = pg.evaluate("window.__long")
    check("volver a entrar al combate: una sola instancia y máximo histórico 1", L['live'] == 1 and L['max'] == 1, json.dumps(L))
    pg.evaluate("document.dispatchEvent(new Event('visibilitychange'))")
    ctx.close()

    # ------------------------------------------------------------ Música 0 / Efectos 0
    ctx, pg = page(Q + "&pilot=piloto", {"master": 1, "music": 0, "sfx": 1})
    until(pg, FIGHT, 120000); pg.mouse.click(600, 400); pg.wait_for_timeout(1500)
    check("Música 0: el bus de música está en 0 y el de efectos activo", pg.evaluate("window.__audio.musicBus.gain.value===0 && window.__audio.sfxBus.gain.value>0"))
    pg.evaluate("window.__taps={}"); pg.evaluate(TAP, 'out')
    for k in range(25): pg.evaluate("window.__arena.pressSlot('basic')"); pg.wait_for_timeout(260)
    o = pg.evaluate(UNTAP, 'out'); st = pg.evaluate("window.__audio.pilot().stats")
    check("Música 0: disparos, impactos y silbidos siguen sonando (salida con energía y sonidos emitidos)", db(o['rms']) > -60 and st['oneShots'] > 10, f"RMS {db(o['rms']):.1f} dBFS; {st['oneShots']} sonidos")
    ctx.close()
    ctx, pg = page(Q + "&pilot=piloto", {"master": 1, "music": 1, "sfx": 0})
    until(pg, FIGHT, 120000); pg.mouse.click(600, 400); pg.wait_for_timeout(1500)
    pg.evaluate("window.__taps={}"); pg.evaluate(TAP, 'sfxBus'); pg.evaluate(TAP, 'musicBus'); pg.wait_for_timeout(1500)
    for k in range(10): pg.evaluate("window.__arena.pressSlot('basic')"); pg.wait_for_timeout(260)
    sf = pg.evaluate(UNTAP, 'sfxBus'); mu = pg.evaluate(UNTAP, 'musicBus')
    check("Efectos 0: no suena ningún efecto del piloto y la música sigue", sf['rms'] < 1e-6 and db(mu['rms']) > -70, f"efectos {db(sf['rms']):.0f} dBFS, música {db(mu['rms']):.1f} dBFS")
    ctx.close()

    # ------------------------------------------------------------ paridad de la simulación (Original vs Piloto)
    def sim_run(mode):
        ctx, pg = page(Q + "&pilot=" + mode, None, rnd=True)
        until(pg, "window.__arena&&window.__arena.match", 120000); pg.mouse.click(600, 400); pg.wait_for_timeout(300)
        # la simulación avanza tick a tick con entradas fijadas por NÚMERO DE TICK (no por reloj): así las dos corridas son comparables
        pg.evaluate("""(()=>{const a=window.__arena, m=a.match; a.__ev=[]; a.__acc=0; const adv=a.runner.advance.bind(a.runner); const DT=1/60;
          a.runner.advance=(dt)=>{ a.__acc+=Math.min(dt,0.1); const out=[]; while(a.__acc>=DT-1e-12){ a.__acc-=DT; const k=Math.round(m.time*60);
            const F=m.fighters, dx=F[1].x-F[0].x, dy=F[1].y-F[0].y; const inp={mx:Math.abs(dx)>70?Math.sign(dx):0,my:Math.abs(dy)>30?Math.sign(dy):0,ax:0,ay:0,free:false,lockToggle:k===200,basic:false,press:{}};
            if(m.state==='fighting'&&k>200){ if(k%40===3) inp.press.basic=true; if(k%210===100) inp.press.a1=true; if(k%330===170) inp.press.a4=true; }
            const ev=adv(DT,inp); for(const e of ev){ a.__ev.push([k,e.type,e.who,e.target,e.slot,e.fx,e.n,e.amount===undefined?null:Math.round(e.amount*1000)/1000,e.mitigated===undefined?null:e.mitigated,e.text||null]); out.push(e);} } return out; };})()""")
        until(pg, "window.__arena.match.time>40", 120000)
        out = pg.evaluate("(()=>{const a=window.__arena,m=a.match; return {ev:a.__ev.filter(e=>e[0]<2400), hp:null, time:m.time, pilot: a.pilotFx? a.pilotFx.log.length:-1, kinds: a.pilotFx? window.__audio.pilot().stats.byKind:null, log: a.pilotFx? a.pilotFx.log.map(e=>e.k):[]}})()")
        ctx.close(); return out
    A = sim_run('original'); B = sim_run('piloto')
    check("Piloto: el modo Piloto sí presentó algo en la corrida de paridad", B['pilot'] > 20, str(B['pilot']))
    check("paridad: mismos eventos de simulación (mismo instante, tipo, daño, bloqueo y proyectil) en Original y Piloto", A['ev'] == B['ev'] and len(A['ev']) > 40, f"{len(A['ev'])} vs {len(B['ev'])} eventos")
    K = B['kinds']; kc = lambda pre: sum(v for k, v in K.items() if k.startswith(pre)); lc = lambda k: B['log'].count(k)
    check("Guerrero conecta y se bloquea: un impacto propio por golpe del Guerrero y una señal de guardia por golpe frenado",
          kc('wHit') == lc('hit') - kc('aHit') + 0 and kc('wHit') > 0 and kc('block') == lc('block') and kc('block') > 0, f"wHit {kc('wHit')}, aHit {kc('aHit')}, block {kc('block')}; log hit {lc('hit')}, block {lc('block')}")
    first = next((i for i, (x, y) in enumerate(zip(A['ev'], B['ev'])) if x != y), -1)
    check("paridad: primer evento distinto (−1 = ninguno)", first == -1, f"índice {first}: {A['ev'][first] if first>=0 else ''} | {B['ev'][first] if first>=0 else ''}")
    dm = lambda R, w: sorted({(e[7], e[8]) for e in R['ev'] if e[1] == 'hit' and e[4] == 'basic' and e[2] == w})
    check("el ataque básico repite el daño de la versión base (mismo daño por golpe en Original y Piloto, Guerrero y Arquero)", dm(A, 0) == dm(B, 0) and dm(A, 1) == dm(B, 1) and dm(B, 0) and dm(B, 1), f"Guerrero {dm(B,0)}, Arquero {dm(B,1)}")

    check("sin errores de consola", not logs, str(logs[:5]))
    b.close()
print(f"\n{sum(res)}/{len(res)} comprobaciones OK"); sys.exit(0 if all(res) else 1)
