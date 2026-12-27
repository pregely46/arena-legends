"""Genera los recursos de marca de la PWA / Android a partir de assets-pwa/icon.svg (v0.9). Diseño propio (sin recursos de terceros).
Uso:  python3 -I tools/pwa/make_assets.py          (necesita playwright y /usr/bin/google-chrome)
Salida (versionada): assets-pwa/icons/*.png, assets-pwa/splash/*.png, assets-pwa/splash.json y los mipmap de android/.
Re-ejecutarlo SOLO si cambia el ícono: el resultado se versiona para que la compilación no dependa de un navegador."""
import os, json, base64
from playwright.sync_api import sync_playwright

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..')
SRC = os.path.join(ROOT, 'assets-pwa')
SVG = open(os.path.join(SRC, 'icon.svg'), encoding='utf8').read()
ICONS = os.path.join(SRC, 'icons'); SPLASH = os.path.join(SRC, 'splash')
os.makedirs(ICONS, exist_ok=True); os.makedirs(SPLASH, exist_ok=True)
GOLD = '#d9b45a'

def inner(rounded):  # el mismo dibujo; «any» con esquinas redondeadas y transparentes, el resto a sangre
    return SVG if not rounded else SVG.replace('<rect width="512" height="512" fill="url(#bg)"/>', '<rect width="512" height="512" rx="112" fill="url(#bg)"/>')
def page(svg, size): return f'<html><body style="margin:0;background:transparent"><div style="width:{size}px;height:{size}px">{svg.replace("width=\"512\" height=\"512\"", f"width=\"{size}\" height=\"{size}\"", 1)}</div></body></html>'

# iPhone / iPad (ancho×alto CSS, factor de píxeles) — se genera vertical y horizontal
DEVICES = [(440,956,3),(402,874,3),(430,932,3),(393,852,3),(428,926,3),(390,844,3),(375,812,3),(414,896,3),(414,896,2),(414,736,3),(375,667,2),(320,568,2),(768,1024,2),(834,1112,2),(834,1194,2),(820,1180,2),(1024,1366,2)]

def splash_html(w, h):
    s = min(w, h) * (0.34 if min(w, h) < 600 else 0.30)
    word = max(14, min(w, h) * 0.055)
    svg = SVG.replace('width="512" height="512"', f'width="{s}" height="{s}"', 1).replace('<rect width="512" height="512" fill="url(#bg)"/>', '<rect width="512" height="512" rx="112" fill="url(#bg)"/>')
    return f'''<html><body style="margin:0;width:{w}px;height:{h}px;background:radial-gradient(ellipse at 50% 42%,#2a1c0e 0%,#120c07 55%,#0b0806 100%);display:flex;flex-direction:column;align-items:center;justify-content:center;font-family:Georgia,'Times New Roman',serif">
<div style="filter:drop-shadow(0 0 {s*0.12}px rgba(255,200,90,.28))">{svg}</div>
<div style="margin-top:{s*0.16}px;color:{GOLD};font-weight:700;letter-spacing:{word*0.28}px;font-size:{word}px;text-shadow:0 2px 10px rgba(0,0,0,.7)">ARENA LEGENDS</div>
<div style="margin-top:{word*0.5}px;width:{s*0.9}px;height:2px;background:linear-gradient(90deg,transparent,{GOLD},transparent);opacity:.7"></div></body></html>'''

with sync_playwright() as p:
    br = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    def shot(html, path, w, h, dpr=1, transparent=False, jpeg=False):
        ctx = br.new_context(viewport={'width': w, 'height': h}, device_scale_factor=dpr); pg = ctx.new_page(); pg.set_content(html); pg.wait_for_timeout(120)
        pg.screenshot(path=path, omit_background=transparent, **({'type': 'jpeg', 'quality': 80} if jpeg else {})); ctx.close()
    for name, size, rounded in [('icon-192.png',192,True),('icon-512.png',512,True),('icon-maskable-512.png',512,False),('apple-touch-icon-180.png',180,False),('favicon-48.png',48,True),('favicon-32.png',32,True)]:
        shot(page(inner(rounded), size), os.path.join(ICONS, name), size, size, 1, rounded)
    meta = []
    for (w, h, d) in DEVICES:
        for orient, (vw, vh) in (('portrait', (w, h)), ('landscape', (h, w))):
            name = f'splash-{w}x{h}@{d}-{orient}.jpg'
            shot(splash_html(vw, vh), os.path.join(SPLASH, name), vw, vh, d, False, True)
            meta.append({'file': name, 'w': w, 'h': h, 'dpr': d, 'orientation': orient})
    json.dump(meta, open(os.path.join(SRC, 'splash.json'), 'w'), indent=1)
    # Android: íconos de lanzador (legado) y de primer plano adaptable (108 dp, motivo dentro de los 66 dp centrales)
    RES = os.path.join(ROOT, 'android/app/src/main/res')
    for dens, px in (('mdpi',48),('hdpi',72),('xhdpi',96),('xxhdpi',144),('xxxhdpi',192)):
        d = os.path.join(RES, f'mipmap-{dens}')
        if not os.path.isdir(d): continue
        shot(page(inner(True), px), os.path.join(d, 'ic_launcher.png'), px, px, 1, True)
        shot(page(inner(True), px), os.path.join(d, 'ic_launcher_round.png'), px, px, 1, True)
        fg = round(px * 108 / 48)
        # primer plano: el motivo SIN fondo, reducido al 61 % para respetar la zona segura, sobre transparente
        art = SVG.replace('<rect width="512" height="512" fill="url(#bg)"/>', '').replace('<circle cx="256" cy="262" r="190" fill="url(#glow)"/>', '')
        art = art.replace('width="512" height="512"', f'width="{fg}" height="{fg}"', 1).replace('<defs>', '<defs>', 1)
        html = f'<html><body style="margin:0;background:transparent"><div style="width:{fg}px;height:{fg}px;display:flex;align-items:center;justify-content:center"><div style="width:{round(fg*0.62)}px;height:{round(fg*0.62)}px">{art.replace(f"width=\"{fg}\" height=\"{fg}\"", "width=\"100%\" height=\"100%\"", 1)}</div></div></body></html>'
        shot(html, os.path.join(d, 'ic_launcher_foreground.png'), fg, fg, 1, True)
    # Android: pantalla de inicio (Theme.SplashScreen usa drawable*/splash.png); mismo diseño, PNG con paleta reducida (peso mínimo)
    from PIL import Image
    import io
    for sub in sorted(os.listdir(RES)):
        f = os.path.join(RES, sub, 'splash.png')
        if not (sub.startswith('drawable') and os.path.isfile(f)): continue
        w, h = Image.open(f).size
        ctx = br.new_context(viewport={'width': w, 'height': h}, device_scale_factor=1); pg = ctx.new_page(); pg.set_content(splash_html(w, h)); pg.wait_for_timeout(120)
        im = Image.open(io.BytesIO(pg.screenshot())).convert('RGB'); ctx.close()
        im.quantize(colors=96, method=Image.Quantize.MEDIANCUT, dither=Image.Dither.FLOYDSTEINBERG).save(f, 'PNG', optimize=True)
    br.close()
print('listo:', len(os.listdir(ICONS)), 'íconos,', len(os.listdir(SPLASH)), 'pantallas de inicio')
