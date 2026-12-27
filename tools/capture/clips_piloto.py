"""Clips cortos CON AUDIO del piloto (Original vs Piloto): mismo combate (Guerrero vs Arquero, Coliseo), un bot juega al jugador (se acerca y ataca con el básico).
Video = grabación de Playwright; audio = salida final del juego (tras el compresor) capturada con un ScriptProcessor y alineada por reloj (±0,1–0,2 s).
Uso: python3 -I tools/capture/clips_piloto.py <original|piloto> <segundos> <salida.mp4> [ruta/index.html]
NO hay parlantes: el clip permite escuchar/ver lo que el juego emite, no sustituye una prueba en el celular real."""
import os, sys, json, time, base64, wave, subprocess, tempfile, shutil
import numpy as np
from playwright.sync_api import sync_playwright
mode, secs, out = sys.argv[1], float(sys.argv[2]), os.path.abspath(sys.argv[3])
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..')
PATH = sys.argv[4] if len(sys.argv) > 4 else os.path.join(ROOT, 'dist-piloto', 'index.html')
ARGS = ["--use-angle=swiftshader","--enable-unsafe-swiftshader","--ignore-gpu-blocklist","--enable-webgl","--no-sandbox","--autoplay-policy=no-user-gesture-required"]
BOT = """(()=>{ const a=window.__arena, m=a.match; const adv=a.runner.advance.bind(a.runner);
  a.runner.advance=(dt)=>{ const F=m.fighters, k=Math.round(m.time*60), dx=F[1].x-F[0].x, dy=F[1].y-F[0].y;
    const inp={mx:Math.abs(dx)>80?Math.sign(dx):0,my:Math.abs(dy)>30?Math.sign(dy):0,ax:0,ay:0,free:false,lockToggle:k===200,basic:false,press:{}};
    if(m.state==='fighting'&&k>200&&k%40===3) inp.press.basic=true; return adv(dt,inp); }; })()"""
TAP = """()=>{ const a=window.__audio, c=a.ctx; const sp=c.createScriptProcessor(4096,2,2); const L=[],R=[]; window.__cap={L,R,sp,t0:Date.now(),sr:c.sampleRate};
  sp.onaudioprocess=e=>{ L.push(new Float32Array(e.inputBuffer.getChannelData(0))); R.push(new Float32Array(e.inputBuffer.getChannelData(1))); };
  a.outNode.connect(sp); sp.connect(c.destination); return Date.now(); }"""
tmp = tempfile.mkdtemp()
with sync_playwright() as p:
    b = p.chromium.launch(executable_path="/usr/bin/google-chrome", args=ARGS)
    ctx = b.new_context(viewport={"width": 960, "height": 540}, locale="es-AR", record_video_dir=tmp, record_video_size={"width": 960, "height": 540})
    pg = ctx.new_page(); t_page = time.time()
    pg.goto("file://" + os.path.abspath(PATH) + f"?debug=1&profile=clip&scene=fight&p=warrior&r=archer&d=easy&arena=coliseum&pilot={mode}&pseed=11")
    for _ in range(600):
        pg.wait_for_timeout(200)
        if pg.evaluate("window.__arena&&window.__arena.match&&window.__arena.match.state==='fighting'"): break
    pg.mouse.click(480, 300); pg.wait_for_timeout(1200)
    pg.evaluate(BOT)
    t_tap = pg.evaluate(TAP) / 1000
    pg.wait_for_timeout(int(secs * 1000))
    cap = pg.evaluate("""()=>{ const c=window.__cap; window.__audio.outNode.disconnect(c.sp); c.sp.disconnect(); const enc=a=>{const n=a.reduce((s,x)=>s+x.length,0); const o=new Int16Array(n); let i=0; for(const x of a) for(const v of x) o[i++]=Math.max(-1,Math.min(1,v))*32767; const u=new Uint8Array(o.buffer); let s=''; const CH=0x8000; for(let j=0;j<u.length;j+=CH) s+=String.fromCharCode.apply(null,u.subarray(j,j+CH)); return btoa(s); };
        return {L:enc(c.L),R:enc(c.R),sr:c.sr}; }""")
    ctx.close(); b.close()
vid = [os.path.join(tmp, f) for f in os.listdir(tmp) if f.endswith('.webm')][0]
L = np.frombuffer(base64.b64decode(cap['L']), dtype='<i2'); R = np.frombuffer(base64.b64decode(cap['R']), dtype='<i2')
wav = os.path.join(tmp, 'a.wav'); w = wave.open(wav, 'wb'); w.setnchannels(2); w.setsampwidth(2); w.setframerate(cap['sr']); w.writeframes(np.stack([L, R], 1).astype('<i2').tobytes()); w.close()
off = max(0.0, t_tap - t_page)
subprocess.run(['ffmpeg', '-y', '-v', 'error', '-ss', f'{off:.2f}', '-t', f'{secs:.2f}', '-i', vid, '-i', wav, '-map', '0:v', '-map', '1:a', '-c:v', 'libx264', '-preset', 'fast', '-crf', '23', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-b:a', '160k', '-shortest', out], check=True)
shutil.copy(wav, out.replace('.mp4', '.wav'))
x = np.concatenate([L, R]).astype(np.float64) / 32768
print(f"{mode}: {out} | {len(L)/cap['sr']:.1f} s de audio, RMS {20*np.log10(max(np.sqrt((x**2).mean()),1e-9)):.1f} dBFS, pico {20*np.log10(max(abs(x).max(),1e-9)):.1f} dBFS | desfase audio/video aprox. {off:.2f} s")
shutil.rmtree(tmp)
