import Phaser from 'phaser';
import { audio } from './audio';
import { settings } from './settings';

export const FONT_UI = 'Trebuchet MS, Verdana, sans-serif';
export const FONT_TITLE = 'Georgia, "Times New Roman", serif';
export const GOLD = 0xd9b45a;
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

/** Botón real: dibuja fondo, borde, texto, reacciona al ratón y suena al pulsar. */
export function button(scene: Phaser.Scene, x: number, y: number, label: string, onClick: () => void, o: ButtonOpts = {}): Button {
  const w = o.w ?? 300, h = o.h ?? 56;
  const c = scene.add.container(x, y) as Button;
  const g = scene.add.graphics();
  const t = text(scene, 0, 0, label, o.size ?? 24, '#f8ecd2', { fontStyle: 'bold', stroke: '#1a0c04', strokeThickness: 3 }).setOrigin(0.5);
  c.add([g, t]);
  fit(t, w - 26);
  let hover = false, down = false, selected = false, focused = false;
  const draw = (): void => {
    g.clear();
    const base = selected ? 0x8a5a1c : o.primary ? 0x9a2a1e : 0x3a2a1e;
    const top = hover ? (o.primary ? 0xd04a30 : 0x6a4a2c) : base + 0x101010;
    g.fillStyle(0x000000, 0.45); g.fillRoundedRect(-w / 2 + 2, -h / 2 + 5, w, h, 12);
    g.fillGradientStyle(top, top, base, base, 1); g.fillRoundedRect(-w / 2, -h / 2 + (down ? 2 : 0), w, h, 12);
    g.lineStyle(3, selected || hover ? 0xffe9a0 : GOLD, 1); g.strokeRoundedRect(-w / 2, -h / 2 + (down ? 2 : 0), w, h, 12);
    g.lineStyle(1, 0xffffff, 0.18); g.strokeRoundedRect(-w / 2 + 4, -h / 2 + 4 + (down ? 2 : 0), w - 8, h - 8, 9);
    if (focused) { // foco de teclado: marco blanco grueso + flechas, visible sin depender del color
      g.lineStyle(4, 0xffffff, 1); g.strokeRoundedRect(-w / 2 - 5, -h / 2 - 5, w + 10, h + 10, 15);
      g.fillStyle(0xffffff, 1);
      g.fillTriangle(-w / 2 - 22, 0, -w / 2 - 10, -9, -w / 2 - 10, 9); g.fillTriangle(w / 2 + 22, 0, w / 2 + 10, -9, w / 2 + 10, 9);
    }
    t.setY(down ? 2 : 0).setAlpha(o.enabled === false ? 0.45 : 1);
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
  c.setLabel = (s: string): void => { t.setText(s); fit(t, w - 26); };
  c.setSelected = (v: boolean): void => { selected = v; draw(); };
  c.label = t;
  if (o.depth !== undefined) c.setDepth(o.depth);
  return c;
}

/** Panel con borde de oro (para tarjetas, ventanas de pausa, etc.). */
export function panel(scene: Phaser.Scene, x: number, y: number, w: number, h: number, alpha = 0.82): Phaser.GameObjects.Graphics {
  const g = scene.add.graphics({ x, y });
  g.fillStyle(0x000000, 0.5); g.fillRoundedRect(-w / 2 + 3, -h / 2 + 6, w, h, 16);
  g.fillGradientStyle(0x2a1c12, 0x2a1c12, 0x120a06, 0x120a06, alpha); g.fillRoundedRect(-w / 2, -h / 2, w, h, 16);
  g.lineStyle(3, GOLD, 1); g.strokeRoundedRect(-w / 2, -h / 2, w, h, 16);
  g.lineStyle(1, 0xffffff, 0.12); g.strokeRoundedRect(-w / 2 + 5, -h / 2 + 5, w - 10, h - 10, 12);
  return g;
}

/** Fondo común de los menús: la arena oscurecida con antorchas y brasas. */
export function menuBackdrop(scene: Phaser.Scene, dim = 0.62): void {
  scene.add.image(640, 360, 'arena').setDepth(-100);
  scene.add.rectangle(640, 360, 2400, 720, 0x0a0604, dim).setDepth(-90);
  scene.add.image(640, 360, 'vignette').setDepth(-80);
}
