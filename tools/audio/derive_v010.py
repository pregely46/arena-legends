#!/usr/bin/env python3 -I
"""
Deriva los efectos nuevos de la v0.10 (cuenta regresiva, gong, hechizos del mago, UI) a partir de las muestras YA versionadas en
assets/audio/sfx (Kenney CC0) más ruido filtrado generado aquí. No descarga nada, no usa material de terceros nuevo.
Uso:  python3 -I tools/audio/derive_v010.py        (reescribe los WAV derivados; son deterministas: semilla fija)
Formato de salida: WAV mono 32 kHz 16 bits, pico a -3 dBFS, igual que el resto del banco.
OJO: los efectos «de ruido» (whoosh, fire, frost) son procesamiento propio de ruido, no grabaciones. Ver docs/AUDIO_V010.md.
"""
import subprocess, wave, sys, pathlib
import numpy as np

ROOT = pathlib.Path(__file__).resolve().parents[2]
SFX = ROOT / 'assets/audio/sfx'
SR = 32000
rng = np.random.default_rng(10)


def load(name):
    w = wave.open(str(SFX / f'{name}.wav'))
    d = np.frombuffer(w.readframes(w.getnframes()), dtype=np.int16).astype(np.float32) / 32768
    return d


def ff(x, af):
    """Pasa un arreglo mono por una cadena de filtros de ffmpeg."""
    p = subprocess.run(['ffmpeg', '-v', 'error', '-f', 'f32le', '-ar', str(SR), '-ac', '1', '-i', 'pipe:0', '-af', af, '-f', 'f32le', '-ar', str(SR), '-ac', '1', 'pipe:1'],
                       input=x.astype(np.float32).tobytes(), capture_output=True, check=True)
    return np.frombuffer(p.stdout, dtype=np.float32).copy()


def pitch(x, r):
    return ff(x, f'asetrate={int(SR * r)},aresample={SR}')


def mix(*parts):
    n = max(len(p[0]) + p[2] for p in parts)
    o = np.zeros(n, np.float32)
    for sig, g, off in parts:
        o[off:off + len(sig)] += sig * g
    return o


def fade(x, a=0.004, b=0.08):
    x = x.copy(); na, nb = int(a * SR), int(b * SR)
    if na: x[:na] *= np.linspace(0, 1, na)
    if nb: x[-nb:] *= np.linspace(1, 0, nb)
    return x


def save(name, x, peak=0.7):
    x = x - x.mean()
    m = np.abs(x).max() or 1
    d = (x / m * peak * 32767).astype(np.int16)
    w = wave.open(str(SFX / f'{name}.wav'), 'wb'); w.setnchannels(1); w.setsampwidth(2); w.setframerate(SR); w.writeframes(d.tobytes()); w.close()
    print(f'  {name}.wav  {len(d) / SR:.2f}s')


def sweep_noise(dur, f0, f1, width, att, dec, seed_off=0):
    """Ruido de banda cuya frecuencia central barre f0->f1 (STFT con ventana gaussiana): desplazamiento de aire."""
    n = int(dur * SR); x = rng.standard_normal(n).astype(np.float32)
    N, H = 1024, 256; win = np.hanning(N); out = np.zeros(n + N, np.float32); fr = np.fft.rfftfreq(N, 1 / SR)
    for i in range(0, n - N, H):
        t = i / n; fc = f0 * (f1 / f0) ** t
        sp = np.fft.rfft(x[i:i + N] * win) * np.exp(-0.5 * ((np.log2(fr + 1) - np.log2(fc)) / width) ** 2)
        out[i:i + N] += np.fft.irfft(sp) * win
    out = out[:n]
    t = np.arange(n) / SR
    env = np.minimum(1, t / att) * np.exp(-t / dec)
    return out * env


def crackle(dur, density, f_lo, f_hi, decay):
    """Chasquidos aislados (brasas / cristal) con densidad decreciente."""
    n = int(dur * SR); o = np.zeros(n, np.float32)
    k = int(density * dur)
    for _ in range(k):
        p = int((rng.random() ** 1.6) * n * 0.9); L = int(rng.uniform(0.004, 0.012) * SR)
        if p + L >= n: continue
        o[p:p + L] += (rng.standard_normal(L) * np.exp(-np.arange(L) / (L / 4)) * rng.uniform(0.2, 1)).astype(np.float32)
    o = ff(o, f'highpass=f={f_lo},lowpass=f={f_hi}')
    return o * np.exp(-np.arange(n) / SR / decay)


def build():
    # ---------- cuenta regresiva: tres golpes graves percusivos (tambor de guerra) a partir de softH/punchH
    for k in range(3):
        body = ff(pitch(load(f'softH_{k % 2}'), 0.85), 'lowpass=f=520,volume=1.3')
        skin = ff(pitch(load(f'punchH_{k % 2}'), 0.78 + 0.05 * k), 'lowpass=f=900')
        wood = ff(pitch(load(f'woodL_{k % 2}'), 0.55), 'lowpass=f=900')
        x = mix((body, 1.0, 0), (skin, 0.7, 0), (wood, 0.35, 0))[:int(0.55 * SR)]
        save(f'drum_{k}', fade(x, 0.002, 0.18))
    # ---------- inicio del combate: gong/campana grave + golpe metálico seco
    bell = pitch(load('bell_0'), 0.55)
    x = mix((bell, 0.8, 0), (ff(pitch(load('metalH_0'), 0.7), 'lowpass=f=2500'), 0.9, 0), (ff(pitch(load('plateH_0'), 0.8), 'lowpass=f=1600'), 0.6, 0))
    x = ff(x, 'aecho=0.8:0.5:55|110:0.25|0.12')[:int(1.5 * SR)]
    save('gong_0', fade(x, 0.002, 0.5))
    # ---------- aire (lanzamientos, esquivas)
    for k in range(2):
        save(f'whoosh_{k}', fade(sweep_noise(0.45, 500 + 200 * k, 2600, 0.9, 0.07, 0.16), 0.004, 0.1))
    # ---------- fuego: ráfaga cálida + chasquidos + golpe sordo inicial
    for k in range(2):
        gust = sweep_noise(0.7, 260, 1500 + 400 * k, 1.1, 0.09, 0.22)
        crk = crackle(0.7, 55, 1500, 5500, 0.28)
        thump = ff(pitch(load(f'softM_{k}'), 0.7), 'lowpass=f=300')
        save(f'fire_{k}', fade(mix((gust, 0.9, 0), (crk, 0.55, 0), (thump, 0.8, 0)), 0.003, 0.2))
    # ---------- hielo: viento frío + fractura de cristal
    for k in range(2):
        wind = sweep_noise(0.7, 3800, 1400, 0.8, 0.10, 0.2)
        glass = ff(pitch(load(f'glassH_{k}'), 0.82), 'highpass=f=500')
        glass2 = ff(pitch(load(f'glassL_{k}'), 0.9), 'highpass=f=700')
        crk = crackle(0.7, 40, 3000, 8000, 0.2)
        save(f'frost_{k}', fade(mix((wind, 0.6, 0), (glass, 0.8, int(0.02 * SR)), (glass2, 0.5, int(0.09 * SR)), (crk, 0.4, 0)), 0.003, 0.2))
    # ---------- arcano / control: resonancia de campana grave con oleaje de ruido (no es un tono limpio de juguete)
    for k in range(2):
        res = ff(pitch(load('bell_0'), 0.42 + 0.06 * k), 'lowpass=f=1100,afade=t=in:d=0.12')
        surge = sweep_noise(0.7, 600, 2000, 1.0, 0.18, 0.22)
        save(f'arcane_{k}', fade(mix((res, 0.7, 0), (surge, 0.6, 0))[:int(0.9 * SR)], 0.01, 0.3))
    # ---------- interfaz: toque seco de madera/metal (sin pitidos)
    for k in range(2):
        t = ff(pitch(load(f'woodL_{k}'), 0.9), 'lowpass=f=2600')[:int(0.09 * SR)]
        save(f'tap_{k}', fade(t, 0.001, 0.04))
    seal = mix((ff(pitch(load('latch_0'), 0.8), 'lowpass=f=3500'), 0.8, 0), (ff(pitch(load('woodL_0'), 0.7), 'lowpass=f=1800'), 0.8, 0))[:int(0.2 * SR)]
    save('seal_0', fade(seal, 0.001, 0.08))
    # ---------- moneda / compra confirmada
    coin = mix((ff(pitch(load('metalL_0'), 1.1), 'highpass=f=700,lowpass=f=6000'), 0.7, 0), (ff(pitch(load('metalL_1'), 0.9), 'highpass=f=700,lowpass=f=6000'), 0.6, int(0.05 * SR)))[:int(0.45 * SR)]
    save('coin_0', fade(coin, 0.001, 0.2))
    # ---------- victoria / derrota / ascenso: golpes ceremoniales (campana grave + tambor), sin melodía de oscilador
    win = mix((ff(pitch(load('bell_0'), 0.7), 'aecho=0.8:0.5:90:0.3'), 0.9, 0), (load('drum_0') if False else ff(pitch(load('softH_0'), 0.62), 'lowpass=f=420'), 1.0, 0), (ff(pitch(load('metalH_1'), 0.75), 'lowpass=f=3000'), 0.6, int(0.01 * SR)))[:int(1.8 * SR)]
    save('fanfare_0', fade(win, 0.002, 0.6))
    lose = mix((ff(pitch(load('softH_1'), 0.8), 'lowpass=f=450'), 1.0, 0), (ff(pitch(load('punchH_0'), 0.7), 'lowpass=f=700'), 0.6, int(0.25 * SR)))[:int(1.3 * SR)]
    save('lament_0', fade(lose, 0.003, 0.5))
    rank = mix((ff(pitch(load('bell_0'), 0.9), 'aecho=0.8:0.5:120:0.3'), 0.9, 0), (ff(pitch(load('bell_0'), 0.6), 'aecho=0.8:0.5:120:0.3'), 0.7, int(0.18 * SR)), (ff(pitch(load('metalM_0'), 0.8), 'lowpass=f=3500'), 0.5, 0))[:int(1.6 * SR)]
    save('chime_0', fade(rank, 0.002, 0.6))


if __name__ == '__main__':
    print('derivando efectos v0.10 →', SFX)
    build()
