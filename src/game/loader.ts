import Phaser from 'phaser';
import { ensureLooks, chooseLooks } from './looksRuntime';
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
  // v0.7: en una pelea se eligen aquí los aspectos (jugador: lo equipado; rival IA: a veces una apariencia) y se cargan sus capas
  const fd = data as { player?: string; rival?: string; looks?: unknown };
  if (key === 'fight' && fd.player && fd.rival && !fd.looks) fd.looks = chooseLooks(fd.player as never, fd.rival as never);
  void ensurePacks(scene, real).catch(() => false)
    .then(() => (fd.looks ? ensureLooks(scene, fd.looks as never).catch(() => undefined) : undefined))
    .then(() => { if (scene.scene.isActive()) scene.scene.start(key, data); }).finally(() => t.destroy());
}
