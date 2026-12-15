import Phaser from 'phaser';
import { t } from '../i18n';
import { COS_BY_ID } from '../meta/cosmetics';
import { rankInfo } from '../meta/ranks';
import { glyphKey } from './glyphs';
import { FONT_UI, GOLD, hexPoints, text } from './ui';

/** Componentes de interfaz reutilizables: barras, insignias de rango, avatares con marco, listas con desplazamiento y avisos. */

export interface Bar { g: Phaser.GameObjects.Graphics; set(frac: number, animate?: boolean): void; destroy(): void }
/** Barra de progreso con fondo, relleno y brillo. `set` anima el relleno. */
export function bar(scene: Phaser.Scene, x: number, y: number, w: number, h: number, color: number, frac = 0): Bar {
  const g = scene.add.graphics({ x, y });
  let cur = Phaser.Math.Clamp(frac, 0, 1);
  const draw = (): void => {
    g.clear();
    g.fillStyle(0x000000, 0.65); g.fillRoundedRect(-2, -2, w + 4, h + 4, h / 2 + 2);
    g.fillStyle(0x24160c, 1); g.fillRoundedRect(0, 0, w, h, h / 2);
    if (cur > 0.002) {
      const fw = Math.max(h, w * cur);
      g.fillStyle(color, 1); g.fillRoundedRect(0, 0, fw, h, h / 2);
      g.fillStyle(0xffffff, 0.28); g.fillRoundedRect(2, 1.5, fw - 4, h * 0.38, h * 0.2);
    }
    g.lineStyle(1.5, GOLD, 0.9); g.strokeRoundedRect(0, 0, w, h, h / 2);
  };
  draw();
  return {
    g,
    set(f: number, animate = false): void {
      const to = Phaser.Math.Clamp(f, 0, 1);
      if (!animate) { cur = to; draw(); return; }
      const o = { v: cur };
      scene.tweens.add({ targets: o, v: to, duration: 700, ease: 'Cubic.easeOut', onUpdate: () => { cur = o.v; draw(); } });
    },
    destroy: () => g.destroy(),
  };
}

/** Insignia de rango (silueta propia de cada rango) con los puntos de división (III · II · I) debajo. */
export function rankBadge(scene: Phaser.Scene, x: number, y: number, size: number, points: number): Phaser.GameObjects.Container {
  const info = rankInfo(points), c = scene.add.container(x, y);
  const img = scene.add.image(0, 0, `rank_${info.rank.id}`).setDisplaySize(size, size);
  c.add(img);
  if (info.rank.divisions) {
    const g = scene.add.graphics();
    for (let i = 0; i < 3; i++) {
      const filled = i < 4 - info.division, px = (i - 1) * size * 0.2, py = size * 0.56;
      g.fillStyle(0x000000, 0.7); g.fillCircle(px, py, size * 0.075);
      g.fillStyle(filled ? info.rank.color : 0x4a3a2a, 1); g.fillCircle(px, py, size * 0.055);
    }
    c.add(g);
  }
  if (info.rank.id === 'legend') scene.tweens.add({ targets: img, scale: { from: img.scale, to: img.scale * 1.06 }, duration: 1100, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
  return c;
}

/** Avatar hexagonal con marco: retrato de clase o emblema (glifo) y el marco equipado. */
export function avatar(scene: Phaser.Scene, x: number, y: number, size: number, avatarId: string, frameId: string): Phaser.GameObjects.Container {
  const c = scene.add.container(x, y), R = size / 2;
  const av = COS_BY_ID[avatarId], fr = COS_BY_ID[frameId];
  const c1 = fr?.art.c1 ?? GOLD, c2 = fr?.art.c2 ?? 0xffffff;
  const g = scene.add.graphics();
  g.fillStyle(0x000000, 0.5); g.fillPoints(hexPoints(2, 4, R), true);
  g.fillStyle(0x1a0f08, 1); g.fillPoints(hexPoints(0, 0, R), true);
  c.add(g);
  const gl = av?.art.glyph ?? 'port_warrior';
  if (gl.startsWith('port_') && scene.textures.exists(gl)) c.add(scene.add.image(0, 0, gl).setDisplaySize(size * 0.88, size * 0.88));
  else c.add(scene.add.image(0, 0, glyphKey(scene, gl)).setDisplaySize(size * 0.5, size * 0.5).setTint(av?.art.c1 ?? 0xffffff));
  const f = scene.add.graphics();
  f.lineStyle(Math.max(3, size * 0.06), c1, 1); f.strokePoints(hexPoints(0, 0, R - 1), true, true);
  f.lineStyle(1.5, c2, 0.9); f.strokePoints(hexPoints(0, 0, R - size * 0.06 - 1), true, true);
  if (frameId !== 'fr_plain') { f.fillStyle(c2, 1); for (let i = 0; i < 6; i++) { const a = (i * Math.PI) / 3; f.fillCircle(Math.sin(a) * R, -Math.cos(a) * R, Math.max(2, size * 0.04)); } }
  c.add(f);
  return c;
}

/** Glifo tintado (logros, retos, cosméticos). */
export const glyph = (scene: Phaser.Scene, x: number, y: number, name: string, size: number, tint = 0xffffff): Phaser.GameObjects.Image =>
  scene.add.image(x, y, glyphKey(scene, name)).setDisplaySize(size, size).setTint(tint);

export interface Scroll { content: Phaser.GameObjects.Container; setHeight(h: number): void; scrollBy(dy: number): void; reset(): void; destroy(): void }
/**
 * Área con desplazamiento vertical (rueda del ratón, arrastre con el dedo o el ratón y flechas ↑↓ desde la escena).
 * Todo lo que se añada a `content` se recorta al rectángulo (x, y, w, h) — coordenadas de pantalla de la esquina superior izquierda.
 */
export function scrollArea(scene: Phaser.Scene, x: number, y: number, w: number, h: number): Scroll {
  const content = scene.add.container(x, y);
  const mg = scene.make.graphics({}, false); mg.fillStyle(0xffffff, 1); mg.fillRect(x, y, w, h);
  const mask = mg.createGeometryMask(); content.setMask(mask);
  let total = h, off = 0, drag = false, sy = 0, so = 0, moved = 0;
  const clamp = (v: number): number => Math.min(0, Math.max(Math.min(0, h - total), v));
  const apply = (): void => { content.y = y + off; };
  const zone = scene.add.zone(x + w / 2, y + h / 2, w, h).setInteractive();
  const wheel = (_p: unknown, _o: unknown, _dx: number, dy: number): void => { off = clamp(off - dy * 0.6); apply(); };
  scene.input.on('wheel', wheel);
  zone.on('pointerdown', (p: Phaser.Input.Pointer) => { drag = true; sy = p.y; so = off; moved = 0; });
  const move = (p: Phaser.Input.Pointer): void => { if (!drag) return; moved = Math.max(moved, Math.abs(p.y - sy)); off = clamp(so + (p.y - sy)); apply(); };
  const up = (): void => { drag = false; };
  scene.input.on('pointermove', move); scene.input.on('pointerup', up); scene.input.on('pointerupoutside', up);
  const destroy = (): void => { scene.input.off('wheel', wheel); scene.input.off('pointermove', move); scene.input.off('pointerup', up); scene.input.off('pointerupoutside', up); zone.destroy(); content.destroy(); mg.destroy(); };
  scene.events.once(Phaser.Scenes.Events.SHUTDOWN, destroy);
  void moved;
  return { content, setHeight: (th: number): void => { total = th; off = clamp(off); apply(); }, scrollBy: (dy: number): void => { off = clamp(off - dy); apply(); }, reset: (): void => { off = 0; apply(); }, destroy };
}

/** Aviso breve no intrusivo (arriba, centrado): no interrumpe el juego ni bloquea la entrada. */
export function toast(scene: Phaser.Scene, msg: string, icon = 'star', color = 0xffd25a, y = 118): void {
  const c = scene.add.container(640, y - 40).setDepth(45000).setAlpha(0);
  const w = Math.min(560, 120 + msg.length * 9);
  const g = scene.add.graphics();
  g.fillStyle(0x000000, 0.55); g.fillRoundedRect(-w / 2 + 2, -20 + 4, w, 40, 12);
  g.fillStyle(0x1c120a, 0.96); g.fillRoundedRect(-w / 2, -20, w, 40, 12); g.lineStyle(2, color, 1); g.strokeRoundedRect(-w / 2, -20, w, 40, 12);
  c.add([g, glyph(scene, -w / 2 + 24, 0, icon, 22, color), text(scene, -w / 2 + 44, 0, msg, 16, '#fff6df', { fontStyle: 'bold', fixedWidth: w - 56, fontFamily: FONT_UI }).setOrigin(0, 0.5)]);
  scene.tweens.add({ targets: c, y, alpha: 1, duration: 260, ease: 'Back.easeOut', hold: 2600, yoyo: true, onYoyo: () => undefined, onComplete: () => c.destroy() });
}

/** Texto «Nivel N» localizado. */
export const levelLabel = (n: number): string => t('lvl.short', { n });
/** Teclas del teclado dentro de una escena (se liberan solas al salir). */
export function onKeys(scene: Phaser.Scene, fn: (e: KeyboardEvent) => void): void {
  const h = (e: KeyboardEvent): void => { if (scene.scene.isActive()) fn(e); };
  window.addEventListener('keydown', h);
  const off = (): void => window.removeEventListener('keydown', h);
  scene.events.once(Phaser.Scenes.Events.SHUTDOWN, off); scene.events.once(Phaser.Scenes.Events.DESTROY, off);
}
