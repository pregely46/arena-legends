import Phaser from 'phaser';
import type { ClassId } from '../meta/profile';
import { shop } from './settings';
import { loadImage } from './spritePacks';

declare const __HEROES__: Record<string, { uri: string; w: number; h: number; ax: number; ay: number }> | undefined;

/**
 * Renders de presentación (v0.10) de los seis luchadores: reposo en alta resolución (celda de 640 px) con su equipo original, para el lobby y la
 * selección. Se generan fuera del juego con el pipeline de sprites (`tools/sprites/extract_heroes.py`); no son atlas de combate.
 * Sólo se muestran cuando el luchador lleva su aspecto original; con cualquier otro equipamiento se usa el sprite vivo (que sí lo dibuja).
 */
export const heroData = (cls: string): { w: number; h: number; ax: number; ay: number } | undefined => (typeof __HEROES__ !== 'undefined' ? __HEROES__ : undefined)?.[cls];

/** ¿Lleva el luchador su equipo original (sin apariencia, arma ni capa de la tienda)? */
export function heroMatchesEquipped(cls: ClassId): boolean {
  const eq = shop.equip[cls] as Record<string, unknown> | undefined;
  return !eq || Object.entries(eq).every(([slot, v]) => !v || (slot === 'look' && v === `look_${cls}_classic`));
}

const loading = new Map<string, Promise<boolean>>();
export function ensureHero(scene: Phaser.Scene, cls: string): Promise<boolean> {
  const key = `hero_${cls}`;
  if (scene.textures.exists(key)) return Promise.resolve(true);
  const d = typeof __HEROES__ !== 'undefined' ? __HEROES__?.[cls] : undefined;
  if (!d) return Promise.resolve(false);
  let p = loading.get(key);
  if (!p) {
    p = loadImage(d.uri).then(img => { if (!scene.textures.exists(key)) scene.textures.addImage(key, img); return true; }).catch(() => false).finally(() => loading.delete(key));
    loading.set(key, p);
  }
  return p;
}

/** Imagen del luchador con los pies en (x, feetY) y `height` px de alto (la imagen está recortada; el ancla se corrige con el manifiesto). */
export function heroImage(scene: Phaser.Scene, cls: string, x: number, feetY: number, height: number, flip = false): Phaser.GameObjects.Image | null {
  const d = heroData(cls); const key = `hero_${cls}`;
  if (!d || !scene.textures.exists(key)) return null;
  const k = height / d.h;
  const im = scene.add.image(x, feetY, key).setOrigin(flip ? 1 - d.ax / d.w : d.ax / d.w, d.ay / d.h).setScale(k);
  if (flip) im.setFlipX(true);
  return im;
}
