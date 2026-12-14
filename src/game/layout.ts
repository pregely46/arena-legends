import Phaser from 'phaser';
import { BASE_W, VIEW_H, viewWidth } from './touchLayout';

/**
 * Encuadre: el juego siempre tiene 720 de alto lógico y entre 1280 y 1720 de ancho según la proporción de la pantalla.
 * El contenido de las pantallas está diseñado para 1280 y se centra con un desplazamiento de cámara (`off`);
 * los controles táctiles usan toda la pantalla (incluidas las bandas laterales) para no tapar la arena.
 */
export const view = { w: BASE_W, off: 0 };

/** Ancho lógico inicial según la proporción de la ventana (se usa al crear el juego, antes de que exista el lienzo). */
export function initialWidth(): number {
  const w = viewWidth(window.innerWidth / Math.max(1, window.innerHeight));
  view.w = w; view.off = (w - BASE_W) / 2;
  return w;
}

export function refit(game: Phaser.Game): void {
  const aspect = window.innerWidth / Math.max(1, window.innerHeight);
  const w = viewWidth(aspect);
  if (!game.canvas || (w === view.w && game.scale.gameSize.width === w)) return;
  view.w = w; view.off = (w - BASE_W) / 2;
  game.scale.setGameSize(w, VIEW_H);
  game.events.emit('viewport');
}

/** Centra la escena en el encuadre actual y se mantiene al día si cambia el tamaño de la ventana. */
export function applyViewport(scene: Phaser.Scene): void {
  const set = (): void => { scene.cameras.main.setScroll(-view.off, 0); };
  set();
  scene.game.events.on('viewport', set);
  const off = (): void => { scene.game.events.off('viewport', set); };
  scene.events.once(Phaser.Scenes.Events.SHUTDOWN, off);
  scene.events.once(Phaser.Scenes.Events.DESTROY, off);
}
