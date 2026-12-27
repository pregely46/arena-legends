"""Captura el bus de ambiente de cada arena a WAV (mono 16 bit) para escucha humana. Producción. Uso: python3 -I tools/audio/capturar_ambiente.py <index.html> <carpeta salida> [segundos=10]
Salida por arena: ambiente_<arena>.wav (nivel REAL del bus, muy bajo) y ambiente_<arena>_normalizado.wav (mismo audio subido a -3 dBFS de pico, sólo para juzgar el timbre)."""
import sys, os, base64, struct, math
from playwright.sync_api import sync_playwright
SRC, OUT = os.path.abspath(sys.argv[1]), sys.argv[2]; SEC = int(sys.argv[3]) if len(sys.argv) > 3 else 10
os.makedirs(OUT, exist_ok=True)
ARGS = ["--use-angle=swiftshader","--enable-unsafe-swiftshader","--ignore-gpu-blocklist","--enable-webgl","--no-sandbox","--autoplay-policy=no-user-gesture-required"]
JS = """async(sec)=>{ const a=window.__audio,c=a.ctx; const sp=c.createScriptProcessor(4096,1,1); const buf=[]; sp.onaudioprocess=e=>{buf.push(new Float32Array(e.inputBuffer.getChannelData(0)))};
  const mute=c.createGain(); mute.gain.value=0; a.ambBus.connect(sp); sp.connect(mute); mute.connect(c.destination); await new Promise(r=>setTimeout(r,sec*1000)); a.ambBus.disconnect(sp);
  let n=0; for(const b of buf) n+=b.length; const o=new Float32Array(n); let p=0; for(const b of buf){o.set(b,p);p+=b.length;} let s=''; const ch=[]; for(let i=0;i<n;i+=8192){ s=''; for(let j=i;j<Math.min(n,i+8192);j++){ const v=Math.max(-1,Math.min(1,o[j])); const q=Math.round(v*32767); s+=String.fromCharCode(q&255,(q>>8)&255); } ch.push(s);} return {sr:c.sampleRate, data:btoa(ch.join(''))}; }"""
def wav(sr, pcm): return b'RIFF' + struct.pack('<I', 36 + len(pcm)) + b'WAVEfmt ' + struct.pack('<IHHIIHH', 16, 1, 1, sr, sr * 2, 2, 16) + b'data' + struct.pack('<I', len(pcm)) + pcm
with sync_playwright() as p:
    b = p.chromium.launch(executable_path="/usr/bin/google-chrome", args=ARGS)
    for arena in ('coliseum', 'ruins', 'sanctuary'):
        pg = b.new_context(viewport={"width": 1280, "height": 720}, locale='es-AR').new_page()
        pg.goto(f"file://{SRC}?debug=1&profile=wv&scene=fight&p=warrior&r=mage&d=easy&arena={arena}")
        pg.wait_for_function("()=>window.__arena&&window.__arena.match&&window.__arena.match.state==='fighting'", timeout=120000); pg.wait_for_timeout(3500)
        r = pg.evaluate(JS, SEC); pcm = base64.b64decode(r['data']); open(f"{OUT}/ambiente_{arena}.wav", 'wb').write(wav(r['sr'], pcm))
        s = struct.unpack('<%dh' % (len(pcm) // 2), pcm); pk = max(abs(v) for v in s) or 1; g = (32767 * 10 ** (-3 / 20)) / pk
        open(f"{OUT}/ambiente_{arena}_normalizado.wav", 'wb').write(wav(r['sr'], struct.pack('<%dh' % len(s), *[int(v * g) for v in s])))
        rms = math.sqrt(sum(v * v for v in s) / len(s)) / 32768; print(arena, 'pico dBFS', round(20 * math.log10(pk / 32768), 1), 'RMS dBFS', round(20 * math.log10(max(rms, 1e-9)), 1), 'x', round(g, 1)); pg.context.close()
    b.close()
