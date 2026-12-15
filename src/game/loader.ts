import Phaser from 'phaser';
import { ensurePacks } from './spritePacks';
import { text } from './ui';

/**
 * Cambia de escena asegurando antes que los sprites de los luchadores estén cargados (los paquetes no residentes se cargan a demanda
 * para acotar la memoria de texturas). Muestra "Cargando…" mientras tanto y nunca bloquea: si falla, la escena usa el arte procedural.
 */
export function startWithPacks(scene: Phaser.Scene, key: string, data: object, ids: readonly string[]): void {
  const t = text(scene, 640, 360, 'Cargando…', 34, '#ffe9a0', { fontStyle: 'bold', stroke: '#000', strokeThickness: 6 }).setOrigin(0.5).setDepth(40000);
  scene.add.rectangle(640, 360, 2400, 720, 0x000000, 0.55).setDepth(39999);
  const real = ids.filter(i => i !== 'dummy');
  void ensurePacks(scene, real).catch(() => false).then(() => { if (scene.scene.isActive()) scene.scene.start(key, data); }).finally(() => t.destroy());
}
