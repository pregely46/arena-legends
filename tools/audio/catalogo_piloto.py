"""Catálogo de sonidos del piloto: reproduce uno por uno (1,3 s de separación) cada sonido nuevo por la cadena real del juego y graba la salida final.
Uso: python3 -I tools/audio/catalogo_piloto.py <salida.wav> [ruta/index.html]   (imprime la lista con el segundo de cada sonido y su nivel)"""
import os, sys, json, base64, wave
import numpy as np
from playwright.sync_api import sync_playwright
out = os.path.abspath(sys.argv[1]); ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..')
PATH = sys.argv[2] if len(sys.argv) > 2 else os.path.join(ROOT, 'dist-piloto', 'index.html')
ARGS = ["--use-angle=swiftshader","--enable-unsafe-swiftshader","--ignore-gpu-blocklist","--enable-webgl","--no-sandbox","--autoplay-policy=no-user-gesture-required"]
L = lambda v: 'ABC'[v]
ITEMS = ([(f"Guerrero · tajo {L(v)} (acierta)", f"s.warriorSwing({v},true)") for v in range(3)] + [(f"Guerrero · tajo {L(v)} (al aire)", f"s.warriorSwing({v},false)") for v in range(3)]
  + [(f"Guerrero · impacto {L(v)}", f"s.warriorHit({v})") for v in range(3)] + [("Guerrero · guardia (golpe frenado)", "s.block()")]
  + [(f"Arquero · suelta {L(v)}", f"s.archerRelease({v})") for v in range(3)]
  + [("Arquero · silbido de la flecha en vuelo (0,9 s)", "s.whistleStart(9001); setTimeout(()=>s.whistleStop(9001),900)"), ("Arquero · flecha acierta", "s.arrowHit()"), ("Arquero · flecha contra columna/muro", "s.arrowStone()")]
  + [(f"Reacción Guerrero {v+1}", f"s.reaction('warrior',{v})") for v in range(3)] + [(f"Reacción Arquero {v+1}", f"s.reaction('archer',{v})") for v in range(3)])
with sync_playwright() as p:
    b = p.chromium.launch(executable_path="/usr/bin/google-chrome", args=ARGS)
    pg = b.new_context(viewport={"width": 960, "height": 540}, locale="es-AR").new_page()
    pg.goto("file://" + os.path.abspath(PATH) + "?debug=1&profile=cat&scene=fight&p=warrior&r=archer&d=easy&arena=coliseum&pilot=piloto&pseed=3")
    for _ in range(300):
        pg.wait_for_timeout(300)
        if pg.evaluate("window.__arena&&window.__arena.match&&window.__arena.match.state==='fighting'"): break
    pg.mouse.click(480, 300); pg.wait_for_timeout(500)
    pg.evaluate("window.__audio.music(null); window.__audio.setPilot(true); window.__audio.music(null)")      # sin música: sólo los sonidos
    pg.evaluate("window.__game.loop.sleep()")
    pg.evaluate("""()=>{ const a=window.__audio, c=a.ctx; const sp=c.createScriptProcessor(4096,2,2); const L=[],R=[]; window.__cap={L,R,sp,sr:c.sampleRate};
      sp.onaudioprocess=e=>{ L.push(new Float32Array(e.inputBuffer.getChannelData(0))); R.push(new Float32Array(e.inputBuffer.getChannelData(1))); }; a.outNode.connect(sp); sp.connect(c.destination); }""")
    pg.wait_for_timeout(600); marks = []; t = 0.6
    for name, call in ITEMS:
        pg.evaluate("(()=>{const s=window.__audio.pilot(); %s})()" % call); marks.append((name, t)); pg.wait_for_timeout(1300); t += 1.3
    cap = pg.evaluate("""()=>{ const c=window.__cap; window.__audio.outNode.disconnect(c.sp); c.sp.disconnect(); const enc=a=>{const n=a.reduce((s,x)=>s+x.length,0); const o=new Int16Array(n); let i=0; for(const x of a) for(const v of x) o[i++]=Math.max(-1,Math.min(1,v))*32767; const u=new Uint8Array(o.buffer); let s=''; for(let j=0;j<u.length;j+=0x8000) s+=String.fromCharCode.apply(null,u.subarray(j,j+0x8000)); return btoa(s); }; return {L:enc(c.L),R:enc(c.R),sr:c.sr}; }""")
    b.close()
Lc = np.frombuffer(base64.b64decode(cap['L']), dtype='<i2'); Rc = np.frombuffer(base64.b64decode(cap['R']), dtype='<i2'); sr = cap['sr']
w = wave.open(out, 'wb'); w.setnchannels(2); w.setsampwidth(2); w.setframerate(sr); w.writeframes(np.stack([Lc, Rc], 1).astype('<i2').tobytes()); w.close()
x = (Lc.astype(float) + Rc) / 2 / 32768
print(f"{out}: {len(x)/sr:.1f} s a {sr} Hz")
for name, t0 in marks:
    seg = x[int(t0 * sr):int((t0 + 1.25) * sr)]; print(f"  {t0:5.1f} s  {name:50s} pico {20*np.log10(max(abs(seg).max(),1e-9)):6.1f} dBFS  RMS {20*np.log10(max(np.sqrt((seg**2).mean()),1e-9)):6.1f} dBFS")
