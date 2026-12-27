"""Prepara la COPIA DE BUCLE de la pista candidata del piloto (la fuente WAV no se toca).
 - lee assets-src/audio-private/pilot/coliseo_candidata_fuente.wav
 - aplica un fundido de salida de 8 ms y uno de entrada de 3 ms (quitan el salto de la unión final->inicio)
 - mide el salto en la unión antes y después
 - codifica con ffmpeg a FLAC (sin pérdida, longitud exacta) y a MP3 160 kbps para comparar tamaño
Uso: python3 -I tools/audio/preparar_pista_piloto.py"""
import wave, subprocess, os, sys, json
import numpy as np
R = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..')
D = os.path.join(R, 'assets-src', 'audio-private', 'pilot')
src = os.path.join(D, 'coliseo_candidata_fuente.wav')
w = wave.open(src); sr, ch, n = w.getframerate(), w.getnchannels(), w.getnframes()
x = np.frombuffer(w.readframes(n), dtype=np.int16).reshape(-1, ch).astype(np.float64) / 32768
def jump(a): return [float(abs(a[0, c] - a[-1, c])) for c in range(a.shape[1])]
rep = {'sr': sr, 'frames': n, 'salto_antes': jump(x)}
y = x.copy(); fo = int(sr * 0.008); fi = int(sr * 0.003)
y[-fo:] *= np.linspace(1, 0, fo)[:, None] ** 1.0
y[:fi] *= np.linspace(0, 1, fi)[:, None]
rep['salto_despues'] = jump(y); rep['pico_dB'] = float(20 * np.log10(abs(y).max()))
out = os.path.join(D, 'coliseo_bucle.wav')
if os.path.exists(out): os.chmod(out, 0o644)
wo = wave.open(out, 'wb'); wo.setnchannels(ch); wo.setsampwidth(2); wo.setframerate(sr)
wo.writeframes((np.clip(y, -1, 1) * 32767).astype('<i2').tobytes()); wo.close()
for ext, args in (('flac', ['-c:a', 'flac', '-compression_level', '8']), ('mp3', ['-c:a', 'libmp3lame', '-b:a', '160k']), ('ogg', ['-c:a', 'libvorbis', '-q:a', '4'])):
    o = os.path.join(D, 'coliseo_bucle.' + ext)
    subprocess.run(['ffmpeg', '-y', '-v', 'error', '-i', out, *args, o], check=True)
    rep['bytes_' + ext] = os.path.getsize(o)
rep['bytes_wav'] = os.path.getsize(out)
print(json.dumps(rep, indent=1))
