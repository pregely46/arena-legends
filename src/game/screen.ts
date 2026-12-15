import Phaser from 'phaser';
import { audio } from './audio';
import { applyViewport } from './layout';
import { menuBackdrop, title, button, fit } from './ui';
import { onKeys } from './widgets';
import { t } from '../i18n';

/** Marco común de las pantallas secundarias: fondo, título, botón «volver» (y ESC). */
export function screen(scene: Phaser.Scene, titleText: string, back: () => void = () => scene.scene.start('menu')): void {
  audio.music('menu');
  applyViewport(scene);
  scene.input.setDefaultCursor('default');
  menuBackdrop(scene, 0.72);
  fit(title(scene, 640, 44, titleText, 44), 700);
  button(scene, 100, 40, '◀ ' + t('common.back'), back, { w: 170, h: 38, size: 14 });
  onKeys(scene, e => { if (e.key === 'Escape') back(); });
}
