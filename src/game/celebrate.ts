import Phaser from 'phaser';
import { settings } from './settings';

/**
 * Efectos de celebración de la victoria (cosméticos, sólo pantalla de resultados y vista previa de la tienda; nunca durante el combate).
 * `area` = zona donde ocurre. Con «efectos reducidos» se omiten. Devuelve los objetos creados (por si hay que limpiarlos).
 */
export type CelebStyle = 'sparks' | 'confetti' | 'fireworks' | 'gold';
export function celebrate(scene: Phaser.Scene, style: CelebStyle | undefined, c1: number, c2: number, area: { x: number; y: number; w: number; h: number }, depth = -10): Phaser.GameObjects.GameObject[] {
  const out: Phaser.GameObjects.GameObject[] = [];
  if (settings.reduceEffects) return out;
  const low = settings.quality === 'low', cols = [c1, c2];
  const add = <T extends Phaser.GameObjects.GameObject>(o: T): T => { out.push(o); return o; };
  const R = Math.random;
  if (style === 'confetti') {
    const palette = [0xff5a5a, 0xffd25a, 0x5ad0ff, 0x7aff7a, 0xff7ad0, c1, c2], n = low ? 22 : 48;
    for (let i = 0; i < n; i++) {
      const r = add(scene.add.rectangle(area.x + R() * area.w, area.y - 20, 6 + R() * 5, 10 + R() * 6, palette[i % palette.length]).setDepth(depth).setAlpha(0));
      scene.tweens.add({ targets: r, y: area.y + area.h, x: r.x + (R() - 0.5) * 140, angle: 360 * (R() > 0.5 ? 1 : -1) * (1 + R()), delay: R() * 1200, duration: 1800 + R() * 1400, ease: 'Sine.easeIn', onStart: () => r.setAlpha(1), onComplete: () => r.destroy() });
    }
  } else if (style === 'fireworks') {
    const bursts = low ? 2 : 4;
    for (let b = 0; b < bursts; b++) {
      const bx = area.x + area.w * (0.15 + R() * 0.7), by = area.y + area.h * (0.15 + R() * 0.45), col = [0xffd25a, 0xff7ad0, 0x7ad0ff, 0xa0ff7a][b % 4];
      scene.time.delayedCall(250 + b * 420, () => {
        if (!scene.sys.isActive()) return;
        for (let i = 0; i < (low ? 10 : 18); i++) {
          const a = (i / (low ? 10 : 18)) * Math.PI * 2, d = 70 + R() * 50;
          const sp = add(scene.add.image(bx, by, 'glow').setBlendMode(Phaser.BlendModes.ADD).setTint(i % 3 === 0 ? c1 : col).setScale(0.18).setDepth(depth));
          scene.tweens.add({ targets: sp, x: bx + Math.cos(a) * d, y: by + Math.sin(a) * d + 30, alpha: 0, scale: 0.05, duration: 900, ease: 'Cubic.easeOut', onComplete: () => sp.destroy() });
        }
        const fl = add(scene.add.image(bx, by, 'glow').setBlendMode(Phaser.BlendModes.ADD).setTint(0xffffff).setScale(0.8).setDepth(depth));
        scene.tweens.add({ targets: fl, scale: 2.4, alpha: 0, duration: 380, onComplete: () => fl.destroy() });
      });
    }
  } else if (style === 'gold') {
    const n = low ? 16 : 34;
    for (let i = 0; i < n; i++) {
      const co = add(scene.add.ellipse(area.x + R() * area.w, area.y - 10, 14, 14, 0xffd040).setStrokeStyle(2, 0xfff0a0).setDepth(depth).setAlpha(0));
      scene.tweens.add({ targets: co, y: area.y + area.h, scaleX: { from: 1, to: 0.15 }, yoyo: false, delay: R() * 1000, duration: 1500 + R() * 1000, ease: 'Quad.easeIn', onStart: () => co.setAlpha(1), onComplete: () => co.destroy() });
      const gl = add(scene.add.image(co.x, area.y + R() * area.h, 'glow').setBlendMode(Phaser.BlendModes.ADD).setTint(0xffe080).setScale(0.1).setAlpha(0).setDepth(depth));
      scene.tweens.add({ targets: gl, alpha: { from: 0.8, to: 0 }, scale: 0.35, delay: R() * 1800, duration: 700, onComplete: () => gl.destroy() });
    }
  } else {
    const n = low ? 14 : 30;
    for (let i = 0; i < n; i++) {
      const sp = add(scene.add.image(area.x + R() * area.w, area.y + R() * 30, 'glow').setBlendMode(Phaser.BlendModes.ADD).setTint(cols[i % 2]).setScale(0.12 + R() * 0.16).setAlpha(0).setDepth(depth));
      scene.tweens.add({ targets: sp, y: sp.y + 90 + R() * 150, x: sp.x + (R() - 0.5) * 120, alpha: { from: 0.9, to: 0 }, delay: R() * 900, duration: 1400 + R() * 900, ease: 'Quad.easeOut', onStart: () => sp.setAlpha(0.9), onComplete: () => sp.destroy() });
    }
  }
  return out;
}
