import Phaser from 'phaser';
import { audio } from './audio';
import { settings } from './settings';
import { BG_H, BG_W, bgTex, ensureArt, hasArt } from './artpacks';

export const FONT_UI = 'Trebuchet MS, Verdana, sans-serif';
export const FONT_TITLE = 'Georgia, "Times New Roman", serif';
export const GOLD = 0xf0b23c;
/** Tokens visuales v0.10 (docs/ART_DIRECTION_V010.md). */
export const TOK = {
  ink: 0x101218, surface: 0x1d2028, surface2: 0x24252b, line: 0x4a3a2c,
  cream: '#f3ebdd', muted: '#b7b1a7', amber: 0xf5af2e, amberL: 0xffd166, amberCss: '#f5af2e', amberLCss: '#ffd166', bronze: 0xa96c37,
  you: 0x39b8ff, foe: 0xff5d4a, ok: '#8fe08f', bad: '#ff8a7a',
  rarity: { common: 0x9aa0a8, uncommon: 0x4fc26a, rare: 0x4a9bff, epic: 0xa764ff, legendary: 0xffb02e } as Record<string, number>,
};
/** Identidad de color por clase: se usa en retratos, barras de vida, tarjetas y pantalla de victoria. */
export const CLASS_COL: Record<string, { main: number; dark: number; light: number; css: string }> = {
  warrior: { main: 0xd9482f, dark: 0x4a120c, light: 0xff9a7a, css: '#ff8a6a' },
  mage: { main: 0x4f7dff, dark: 0x101a5a, light: 0xa6c0ff, css: '#9cb8ff' },
  assassin: { main: 0x9a58e8, dark: 0x24103e, light: 0xd3b0ff, css: '#c9a0ff' },
  archer: { main: 0x4fb862, dark: 0x0e2a14, light: 0xa8f0b0, css: '#8fe09a' },
  barbarian: { main: 0xe0762a, dark: 0x3a1606, light: 0xffc08a, css: '#ffa860' },
  rogue: { main: 0x7acb2a, dark: 0x16280a, light: 0xc4f58a, css: '#b0e870' },
  dummy: { main: 0xb59a5a, dark: 0x2a2418, light: 0xe6d6a0, css: '#e6d6a0' },
};
/** Altura aproximada de la cabeza sobre los pies (px del mundo): para barras de vida, marcas y textos flotantes. */
export const HEAD_Y: Record<string, number> = { warrior: 126, mage: 146, assassin: 110, archer: 114, barbarian: 128, rogue: 108, dummy: 104 };
/** Polígono hexagonal de punta arriba (para retratos y marcos). */
export const hexPoints = (cx: number, cy: number, r: number): Phaser.Math.Vector2[] =>
  [0, 1, 2, 3, 4, 5].map(i => new Phaser.Math.Vector2(cx + r * Math.sin((i * Math.PI) / 3), cy - r * Math.cos((i * Math.PI) / 3)));

/** Factor de tamaño de texto de la interfaz (accesibilidad: texto grande). */
export const textScale = (): number => (settings.textSize === 'large' ? 1.15 : 1);
export function text(scene: Phaser.Scene, x: number, y: number, s: string, size = 20, color = '#f4ead6', opts: Phaser.Types.GameObjects.Text.TextStyle = {}): Phaser.GameObjects.Text {
  return scene.add.text(x, y, s, { fontFamily: FONT_UI, fontSize: `${Math.round(size * textScale() * 10) / 10}px`, color, resolution: 2, ...opts });
}
/** Reduce el texto (escala) para que quepa en `maxW` px: las traducciones largas no se salen del botón ni se solapan. */
export function fit<T extends Phaser.GameObjects.Text>(t: T, maxW: number): T {
  t.setScale(1);
  if (t.width > maxW) t.setScale(Math.max(0.55, maxW / t.width));
  return t;
}
export function title(scene: Phaser.Scene, x: number, y: number, s: string, size = 64): Phaser.GameObjects.Text {
  const t = scene.add.text(x, y, s, { fontFamily: FONT_TITLE, fontSize: `${size}px`, fontStyle: 'bold', color: '#f6d98a', stroke: '#3a1a06', strokeThickness: Math.round(size / 9), resolution: 2, shadow: { offsetX: 0, offsetY: 4, color: '#000', blur: 10, fill: true } }).setOrigin(0.5);
  return t;
}

export interface ButtonOpts { w?: number; h?: number; size?: number; primary?: boolean; enabled?: boolean; depth?: number }
export interface Button extends Phaser.GameObjects.Container { setLabel(s: string): void; setSelected(v: boolean): void; setFocused(v: boolean): void; activate(): void; label: Phaser.GameObjects.Text }

/** Silueta biselada (esquinas cortadas) para el botón primario: original, sin imitar ninguna marca. */
function bevel(g: Phaser.GameObjects.Graphics, x: number, y: number, w: number, h: number, c: number, fill: boolean): void {
  const pts = [[x + c, y], [x + w - c, y], [x + w, y + h / 2], [x + w - c, y + h], [x + c, y + h], [x, y + h / 2]];
  g.beginPath(); g.moveTo(pts[0][0], pts[0][1]); for (let i = 1; i < pts.length; i++) g.lineTo(pts[i][0], pts[i][1]); g.closePath();
  if (fill) g.fillPath(); else g.strokePath();
}

/**
 * Botón real (v0.10). Estados: normal, hover, pulsado, foco de teclado (marco blanco + flechas), seleccionado y desactivado.
 * `primary` = acción principal (ámbar biselado, texto oscuro); sin `primary` = secundario sobrio (superficie oscura, texto claro, borde fino).
 */
export function button(scene: Phaser.Scene, x: number, y: number, label: string, onClick: () => void, o: ButtonOpts = {}): Button {
  const w = o.w ?? 300, h = o.h ?? 56;
  const c = scene.add.container(x, y) as Button;
  const g = scene.add.graphics();
  const dark = !!o.primary;
  const t = text(scene, 0, 0, label, o.size ?? 24, dark ? '#2a1704' : TOK.cream, dark ? { fontStyle: 'bold' } : { fontStyle: 'bold' }).setOrigin(0.5);
  c.add([g, t]);
  fit(t, w - 34);
  let hover = false, down = false, selected = false, focused = false;
  const draw = (): void => {
    g.clear();
    const off = down ? 2 : 0, dis = o.enabled === false;
    g.fillStyle(0x000000, 0.45);
    if (dark) bevel(g, -w / 2 + 1, -h / 2 + 5, w, h, h * 0.3, true); else g.fillRoundedRect(-w / 2 + 1, -h / 2 + 4, w, h, 10);
    if (dark) {
      const top = dis ? 0x6a6660 : hover ? 0xffe08a : 0xffc752, bot = dis ? 0x4a4743 : hover ? 0xf2a521 : 0xe9961a;
      g.fillGradientStyle(top, top, bot, bot, 1);
      bevel(g, -w / 2, -h / 2 + off, w, h, h * 0.3, true);
      g.lineStyle(2, dis ? 0x7a756e : 0xfff0b8, 0.9); bevel(g, -w / 2 + 1, -h / 2 + 1 + off, w - 2, h - 2, h * 0.3, false);
      g.fillStyle(0xffffff, dis ? 0.06 : 0.22); g.fillRect(-w / 2 + h * 0.3, -h / 2 + 3 + off, w - h * 0.6, h * 0.22);
    } else {
      const base = selected ? 0x3c2c1a : TOK.surface2, topc = hover ? 0x3a3b44 : base;
      g.fillGradientStyle(topc, topc, TOK.surface, TOK.surface, 0.96);
      g.fillRoundedRect(-w / 2, -h / 2 + off, w, h, 10);
      g.lineStyle(selected ? 2 : 1.5, selected || hover ? TOK.amber : TOK.line, dis ? 0.35 : 1);
      g.strokeRoundedRect(-w / 2, -h / 2 + off, w, h, 10);
    }
    if (focused) { // foco de teclado: marco blanco + flechas, visible sin depender del color
      g.lineStyle(3, 0xffffff, 1);
      if (dark) bevel(g, -w / 2 - 5, -h / 2 - 5, w + 10, h + 10, h * 0.3 + 4, false); else g.strokeRoundedRect(-w / 2 - 5, -h / 2 - 5, w + 10, h + 10, 14);
      g.fillStyle(0xffffff, 1);
      g.fillTriangle(-w / 2 - 22, 0, -w / 2 - 10, -9, -w / 2 - 10, 9); g.fillTriangle(w / 2 + 22, 0, w / 2 + 10, -9, w / 2 + 10, 9);
    }
    t.setY(off).setAlpha(dis ? 0.5 : 1);
  };
  draw();
  c.setSize(w, h);
  c.setInteractive({ useHandCursor: true });
  c.on('pointerover', () => { if (o.enabled === false) return; hover = true; audio.play('hover'); draw(); scene.tweens.add({ targets: c, scale: 1.03, duration: 90 }); });
  c.on('pointerout', () => { hover = false; down = false; draw(); scene.tweens.add({ targets: c, scale: 1, duration: 90 }); });
  c.on('pointerdown', () => { if (o.enabled === false) return; down = true; draw(); });
  c.on('pointerup', () => { if (!down) return; down = false; draw(); audio.unlock(); audio.play('click'); onClick(); });
  c.setFocused = (v: boolean): void => { focused = v; draw(); if (v) scene.tweens.add({ targets: c, scale: { from: 1.0, to: 1.04 }, duration: 100 }); else c.setScale(1); };
  c.activate = (): void => { if (o.enabled === false) return; audio.unlock(); audio.play('click'); onClick(); };
  c.setLabel = (s: string): void => { t.setText(s); fit(t, w - 34); };
  c.setSelected = (v: boolean): void => { selected = v; draw(); };
  c.label = t;
  if (o.depth !== undefined) c.setDepth(o.depth);
  return c;
}

/** Panel (v0.10): superficie oscura translúcida, borde fino de bronce y sombra suave. Los marcos ornamentados se reservan a rangos y premios. */
export function panel(scene: Phaser.Scene, x: number, y: number, w: number, h: number, alpha = 0.82): Phaser.GameObjects.Graphics {
  const g = scene.add.graphics({ x, y });
  g.fillStyle(0x000000, 0.4); g.fillRoundedRect(-w / 2 + 2, -h / 2 + 5, w, h, 12);
  g.fillGradientStyle(TOK.surface, TOK.surface, TOK.ink, TOK.ink, Math.min(0.94, alpha + 0.06)); g.fillRoundedRect(-w / 2, -h / 2, w, h, 12);
  g.lineStyle(1.5, TOK.line, 1); g.strokeRoundedRect(-w / 2, -h / 2, w, h, 12);
  g.lineStyle(1, 0xffffff, 0.05); g.strokeRoundedRect(-w / 2 + 4, -h / 2 + 4, w - 8, h - 8, 9);
  return g;
}

/**
 * Fondo común de los menús: coliseo al atardecer prerenderizado (`hallArt.ts`). `dim` (0–1) oscurece para dar legibilidad;
 * `variant`: 'hall' (patio), 'armory' (armería) o 'dim' (borroso, para ajustes). Chispas de brasa: pocos sprites, sólo con efectos activados.
 */
export function menuBackdrop(scene: Phaser.Scene, dim = 0.5, variant: 'hall' | 'armory' | 'dim' = 'hall', art?: string): void {
  const key = variant === 'armory' ? 'hall_armory' : variant === 'dim' ? 'hall_dim' : 'hall';
  const base = scene.add.image(640, 360, scene.textures.exists(key) ? key : 'arena').setDepth(-100);
  // arte externo (1720×720, sin estirar: la franja central de 1280 px queda al centro y las bandas se ven en pantallas alargadas); el procedural es el respaldo
  if (art && hasArt('bg:' + art)) {
    const put = (fade: boolean): void => {
      if (scene.sys.settings.status >= Phaser.Scenes.SHUTDOWN) return;   // (durante create() el estado aún no es RUNNING)
      const im = scene.add.image(640, 360, bgTex(art)).setDepth(-99).setDisplaySize(BG_W, BG_H); base.setVisible(false);
      if (fade) { im.setAlpha(0); scene.tweens.add({ targets: im, alpha: 1, duration: 220 }); }
    };
    if (scene.textures.exists(bgTex(art))) { void ensureArt(scene, 'bg:' + art); put(false); }
    else { base.setTint(0x1a1210); void ensureArt(scene, 'bg:' + art).then(ok => { if (ok) put(true); else base.clearTint(); }); }
  }
  // con arte externo el velo es más liviano (el fondo ya está compuesto para dejar zonas calmas)
  if (dim > 0) scene.add.rectangle(640, 360, 2400, 720, 0x0a0608, Math.min(0.85, dim * (art && hasArt('bg:' + art) ? 0.42 : 0.62))).setDepth(-90);
  // franja de legibilidad a la izquierda (menús con lista) y base más oscura
  const g = scene.add.graphics().setDepth(-89);
  g.fillGradientStyle(0x08060a, 0x08060a, 0x08060a, 0x08060a, 0.7, 0, 0.7, 0); g.fillRect(-300, 0, 760, 720);
  g.fillGradientStyle(0x08060a, 0x08060a, 0x08060a, 0x08060a, 0, 0, 0.55, 0.55); g.fillRect(-300, 520, 1900, 200);
  if (!settings.reduceEffects && settings.quality !== 'low' && variant !== 'dim' && scene.textures.exists('spark')) {
    for (let i = 0; i < 6; i++) {
      const sp = scene.add.image(Phaser.Math.Between(120, 1160), Phaser.Math.Between(420, 700), 'spark').setTint(0xffa040).setAlpha(0.0).setScale(0.5 + Math.random() * 0.4).setDepth(-60).setBlendMode(Phaser.BlendModes.ADD);
      scene.tweens.add({ targets: sp, y: sp.y - 180 - Math.random() * 120, x: sp.x + (Math.random() - 0.5) * 60, alpha: { from: 0, to: 0.7 }, duration: 2800 + Math.random() * 2600, delay: Math.random() * 3000, repeat: -1, yoyo: false, onRepeat: () => { sp.y = Phaser.Math.Between(480, 700); sp.x = Phaser.Math.Between(120, 1160); sp.setAlpha(0); } });
    }
  }
}
