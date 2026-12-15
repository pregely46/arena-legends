#!/usr/bin/env python3
"""Prepara el audio de ARENA LEGENDS v0.5.2 a partir de los originales (no se versionan los de Pixabay).

Uso (desde la raíz del repo):
  python3 -I tools/audio/prepare_audio.py --pixabay DIR_CON_LOS_MP3 --kenney-impact kenney_impact-sounds.zip --kenney-rpg kenney_rpg-audio.zip

Salidas:
  assets/audio/sfx/*.wav            Kenney (CC0): se versionan y se incrustan en el HTML.
  assets-src/audio-private/         Pixabay (música + impacto de armadura): IGNORADO por git; se incrusta sólo dentro del HTML.
Requiere ffmpeg (libmp3lame). WAV mono 32 kHz 16 bits: sin retardo de codificador (sincronía exacta en Safari).
"""
import argparse, glob, os, re, shutil, subprocess, sys, tempfile, zipfile

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
SFX_OUT = os.path.join(ROOT, 'assets', 'audio', 'sfx')
PRIV = os.path.join(ROOT, 'assets-src', 'audio-private')

# prefijo de salida -> (zip, patrón de origen, cuántos, ganancia previa dB, recorte máx. s)
KENNEY = {
    'plateL': ('impact', 'impactPlate_light_00{n}.ogg', 3), 'plateM': ('impact', 'impactPlate_medium_00{n}.ogg', 3), 'plateH': ('impact', 'impactPlate_heavy_00{n}.ogg', 2),
    'metalL': ('impact', 'impactMetal_light_00{n}.ogg', 3), 'metalM': ('impact', 'impactMetal_medium_00{n}.ogg', 3), 'metalH': ('impact', 'impactMetal_heavy_00{n}.ogg', 3),
    'punchM': ('impact', 'impactPunch_medium_00{n}.ogg', 2), 'punchH': ('impact', 'impactPunch_heavy_00{n}.ogg', 2),
    'softM': ('impact', 'impactSoft_medium_00{n}.ogg', 2), 'softH': ('impact', 'impactSoft_heavy_00{n}.ogg', 2),
    'woodL': ('impact', 'impactWood_light_00{n}.ogg', 2), 'glassL': ('impact', 'impactGlass_light_00{n}.ogg', 2), 'glassH': ('impact', 'impactGlass_heavy_00{n}.ogg', 2),
    'bell': ('impact', 'impactBell_heavy_00{n}.ogg', 1),
    'stepC': ('impact', 'footstep_concrete_00{n}.ogg', 5), 'stepS': ('impact', 'footstep_snow_00{n}.ogg', 5),
    'stepR': ('rpg', 'footstep0{n}.ogg', 5),
    'slice': ('rpg', 'knifeSlice{n}.ogg', 2), 'draw': ('rpg', 'drawKnife{n}.ogg', 3), 'cloth': ('rpg', 'cloth{n}.ogg', 4), 'belt': ('rpg', 'clothBelt{n}.ogg', 2),
    'creak': ('rpg', 'creak{n}.ogg', 3), 'chop': ('rpg', 'chop.ogg', 1), 'click': ('rpg', 'metalClick.ogg', 1), 'latch': ('rpg', 'metalLatch.ogg', 1),
}

def run(*a):
    return subprocess.run(a, check=True, capture_output=True, text=True)

def peak_gain(path, target=-3.0):
    r = subprocess.run(['ffmpeg', '-hide_banner', '-i', path, '-af', 'volumedetect', '-f', 'null', '-'], capture_output=True, text=True)
    m = re.search(r'max_volume: (-?[\d.]+) dB', r.stderr)
    return (target - float(m.group(1))) if m else 0.0

def to_wav(src, dst, extra='', maxlen=1.2):
    g = peak_gain(src)
    # recorta silencio inicial, limita la duración, cola corta y normaliza el pico a -3 dBFS
    chain = f"silenceremove=start_periods=1:start_threshold=-45dB,atrim=0:{maxlen},asetpts=PTS-STARTPTS,{extra}volume={g:.2f}dB"
    run('ffmpeg', '-y', '-v', 'error', '-i', src, '-ac', '1', '-ar', '32000', '-af', chain, '-c:a', 'pcm_s16le', dst)

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--pixabay', help='carpeta con los tres MP3 de Pixabay')
    ap.add_argument('--kenney-impact'); ap.add_argument('--kenney-rpg')
    a = ap.parse_args()
    os.makedirs(SFX_OUT, exist_ok=True)
    if a.kenney_impact and a.kenney_rpg:
        tmp = tempfile.mkdtemp()
        dirs = {}
        for k, z in (('impact', a.kenney_impact), ('rpg', a.kenney_rpg)):
            d = os.path.join(tmp, k); zipfile.ZipFile(z).extractall(d); dirs[k] = d
        for prefix, (zk, pat, n) in KENNEY.items():
            for i in range(n):
                name = pat.replace('{n}', '' if n == 1 and '{n}' not in pat else str(i if 'impact' in pat or 'footstep_' in pat else (i if 'footstep0' in pat else i + 1)))
                cand = glob.glob(os.path.join(dirs[zk], '**', name), recursive=True)
                if not cand:  # primer elemento sin número (knifeSlice.ogg)
                    cand = glob.glob(os.path.join(dirs[zk], '**', pat.replace('{n}', '')), recursive=True)
                if not cand: print('falta', name); continue
                to_wav(cand[0], os.path.join(SFX_OUT, f'{prefix}_{i}.wav'), maxlen=0.9 if prefix.startswith('step') else 1.0)
        shutil.copy(os.path.join(dirs['impact'], 'License.txt'), os.path.join(ROOT, 'licenses', 'KENNEY_IMPACT_SOUNDS_LICENSE.txt'))
        shutil.copy(os.path.join(dirs['rpg'], 'License.txt'), os.path.join(ROOT, 'licenses', 'KENNEY_RPG_AUDIO_LICENSE.txt'))
        shutil.rmtree(tmp)
    if a.pixabay:
        os.makedirs(PRIV, exist_ok=True)
        def find(key):
            c = glob.glob(os.path.join(a.pixabay, f'*{key}*.mp3')); assert c, key; return c[0]
        for key, out, dur in (('fantasy-medieval-epic', 'music_menu.mp3', None), ('medieval-adventure-cinematic', 'music_combat.mp3', None)):
            src = find(key)
            d = float(run('ffprobe', '-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', src).stdout)
            af = f"loudnorm=I=-21:TP=-2:LRA=9,afade=t=in:d=0.8,afade=t=out:st={d-3.5:.2f}:d=3.5"
            run('ffmpeg', '-y', '-v', 'error', '-i', src, '-map_metadata', '-1', '-ac', '2', '-ar', '44100', '-af', af, '-c:a', 'libmp3lame', '-b:a', '96k', os.path.join(PRIV, out))
        arm = find('armor-impact')
        to_wav(arm, os.path.join(PRIV, 'armor_0.wav'), maxlen=0.95)
        to_wav(arm, os.path.join(PRIV, 'armor_1.wav'), extra='asetrate=28800,aresample=32000,', maxlen=0.8)   # ≈ -2 semitonos: variante más grave
        to_wav(arm, os.path.join(PRIV, 'armor_2.wav'), extra='asetrate=35000,aresample=32000,', maxlen=0.7)   # ≈ +1,5 semitonos: variante más aguda
    print('listo')

if __name__ == '__main__':
    main()
