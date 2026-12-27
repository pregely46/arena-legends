import Phaser from 'phaser';
import { FighterView } from './fighterView';
import { CLASS_COL, hexPoints } from './ui';
import { artTex } from './artpacks';

/** Retratos redondos del HUD, dibujados con el mismo esqueleto 2.5D que los personajes. */
export function makePortraits(scene: Phaser.Scene): void {
  const SIZE = 96, C = SIZE / 2;
  for (const cls of ['warrior', 'mage', 'assassin', 'archer', 'barbarian', 'rogue', 'dummy'] as const) {
    const photo = scene.textures.exists(`px_${cls}_portrait`) ? `px_${cls}_portrait` : null;
    const v = new FighterView(scene, cls, 0);
    v.setPreviewScale(cls === 'mage' ? 1.8 : 1.95);
    v.update({ x: 0, y: 0, face: Math.PI / 2 - 0.35, vx: 0, vy: 0, stun: false, root: false, slow: false, guard: false, shieldFrac: 0, dashing: false, rolling: false, castSlot: null, castFx: null, castProgress: 0, zonePending: false, lastHitAgo: 99, dead: false, victory: false, ended: false, hpFrac: 1 }, 0.016, true);
    const hx = v.headS.x, hy = v.headS.y;
    const rt = scene.add.renderTexture(0, 0, SIZE, SIZE).setVisible(false);
    // fondo
    const bg = scene.add.graphics();
    const top = cls === 'warrior' ? 0xb23a2c : cls === 'mage' ? 0x4d4ad8 : cls === 'dummy' ? 0x6a5a40 : CLASS_COL[cls].main, bot = cls === 'warrior' ? 0x2a0c0a : cls === 'mage' ? 0x120e44 : CLASS_COL[cls].dark;
    bg.fillGradientStyle(top, top, bot, bot, 1); bg.fillRect(0, 0, SIZE, SIZE);
    rt.draw(bg, 0, 0);
    const art = scene.textures.exists(artTex(`portrait:${cls}`)) ? artTex(`portrait:${cls}`) : null;
    if (art) {
      // retrato de arte externo (192×192, fondo del color de la clase): se reduce al tamaño del hexágono
      const im = scene.add.image(0, 0, art).setOrigin(0.5, 0.5).setScale(SIZE / 192).setVisible(false);
      rt.draw(im, C, C); im.destroy();
    } else if (photo) {
      const im = scene.add.image(0, 0, photo).setOrigin(0.5, 0.5).setScale(SIZE / 192 * 1.12).setVisible(false);
      rt.draw(im, C, C + 4); im.destroy();
    } else {
      rt.draw(v.glow, C - hx, C - 4 - hy);
      rt.draw(v.g, C - hx, C - 4 - hy);
    }
    // recorte hexagonal: borra lo que queda fuera
    const R = C - 2, er = scene.add.graphics();
    er.fillStyle(0xffffff, 1);
    for (let y = 0; y < SIZE; y++) {
      const dy = Math.abs(y + 0.5 - C);
      const half = dy <= R / 2 ? R * 0.866 : dy >= R ? 0 : (R * 0.866 * (R - dy)) / (R / 2);
      er.fillRect(0, y, C - half, 1); er.fillRect(C + half, y, C - half, 1);
    }
    rt.erase(er, 0, 0);
    // marco: anillo del color de la clase + filete dorado interior
    const col = CLASS_COL[cls];
    const fr = scene.add.graphics();
    fr.lineStyle(6, col.main, 1); fr.strokePoints(hexPoints(C, C, R - 2), true, true);
    fr.lineStyle(2, 0xe2b848, 1); fr.strokePoints(hexPoints(C, C, R - 6), true, true);
    fr.lineStyle(1.2, 0x000000, 0.55); fr.strokePoints(hexPoints(C, C, R - 8.5), true, true);
    rt.draw(fr, 0, 0);
    rt.saveTexture(cls === 'dummy' ? 'port_dummy' : `port_${cls}`);
    bg.destroy(); er.destroy(); fr.destroy(); v.destroy(); rt.destroy();
  }
}
