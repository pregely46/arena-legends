import Phaser from 'phaser';
import { audio } from './audio';
import { applyViewport } from './layout';
import { menuBackdrop } from './ui';
import { header, onKeys, wallet } from './widgets';

/** Marco común de las pantallas secundarias (v0.10): fondo del coliseo, encabezado con flecha de volver, saldo y ESC. */
export function screen(scene: Phaser.Scene, titleText: string, back: () => void = () => scene.scene.start('menu'), variant: 'hall' | 'armory' | 'dim' = 'hall', art?: string): ReturnType<typeof header>['row'] {
  audio.music('menu');
  applyViewport(scene);
  scene.input.setDefaultCursor('default');
  menuBackdrop(scene, 0.55, variant, art);
  const h = header(scene, titleText, back);
  wallet(scene, 1190, 42, () => scene.scene.start('shop', { mode: 'store' }));
  onKeys(scene, e => { if (e.key === 'Escape') back(); });
  return h.row;
}
