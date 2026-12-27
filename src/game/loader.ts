import Phaser from 'phaser';
import { ensureLooks, chooseLooks } from './looksRuntime';
import { ensurePacks } from './spritePacks';
import { text } from './ui';
import { ensureArena, ensureDummy, ensureFx } from './combatArt';
import type { ArenaId } from '../sim/config';
import { BG_H, BG_W, artTex, ensureArt, hasArt } from './artpacks';

/**
 * Cambia de escena asegurando antes que los sprites de los luchadores estén cargados (los paquetes no residentes se cargan a demanda
 * para acotar la memoria de texturas). Muestra "Cargando…" mientras tanto y nunca bloquea: si falla, la escena usa el arte procedural.
 */
export function startWithPacks(scene: Phaser.Scene, key: string, data: object, ids: readonly string[]): void {
  const t = text(scene, 640, 360, 'Cargando…', 34, '#ffe9a0', { fontStyle: 'bold', stroke: '#000', strokeThickness: 6 }).setOrigin(0.5).setDepth(40000);
  const veil = scene.add.rectangle(640, 360, 2400, 720, 0x000000, 0.55).setDepth(39999);
  // arte de carga (puerta del coliseo): sólo si ya está decodificado (no se espera por él); el velo oscuro conserva la legibilidad
  if (hasArt('bg:bg_loading') && scene.textures.exists(artTex('bg:bg_loading'))) { const im = scene.add.image(640, 360, artTex('bg:bg_loading')).setDepth(39998).setDisplaySize(BG_W, BG_H); veil.setAlpha(0.35); void ensureArt(scene, 'bg:bg_loading'); void im; }
  else if (hasArt('bg:bg_loading')) void ensureArt(scene, 'bg:bg_loading');
  const real = ids.filter(i => i !== 'dummy');
  // v0.7: en una pelea se eligen aquí los aspectos (jugador: lo equipado; rival IA: a veces una apariencia) y se cargan sus capas
  const fd = data as { player?: string; rival?: string; looks?: unknown; arena?: string; mode?: string };
  if (key === 'fight' && fd.player && fd.rival && !fd.looks) fd.looks = chooseLooks(fd.player as never, fd.rival as never);
  void ensurePacks(scene, real).catch(() => false)
    .then(() => (fd.looks ? ensureLooks(scene, fd.looks as never).catch(() => undefined) : undefined))
    .then(() => (key === 'fight' ? Promise.all([ensureArena(scene, (fd.arena ?? 'coliseum') as ArenaId), ensureFx(scene), fd.mode === 'training' ? ensureDummy(scene) : undefined]).catch(() => undefined) : undefined))
    .then(() => { if (scene.scene.isActive()) scene.scene.start(key, data); }).finally(() => t.destroy());
}
