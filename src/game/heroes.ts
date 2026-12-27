import Phaser from 'phaser';
import type { ClassId } from '../meta/profile';
import { shop } from './settings';
import { loadImage } from './spritePacks';
import { artEntry, artTex, hasArt } from './artpacks';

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

// ---------------------------------------------------------------------------------------------------------------------------------
// v0.10 (arte externo): ilustraciones de presentación de los héroes clásicos (`hero:hero_<clase>`) y de las 24 apariencias (`hero:look_<id>`).
// Son interpretaciones artísticas del diseño, NO el equipo exacto del sprite de combate: sólo se muestran cuando el luchador lleva únicamente su
// apariencia (clásica o completa); con piezas sueltas de la tienda (arma, capa, escudo…) se conserva la vista viva del equipo real.
// Respaldo en cadena: ilustración → render anterior (`__HEROES__`) → sprite vivo.
// ---------------------------------------------------------------------------------------------------------------------------------

/** Clave del arte (`hero:…`) que corresponde a lo que lleva el luchador, o null si hay que mostrar la vista viva (piezas sueltas o sin ilustración). */
export function heroArtKey(cls: ClassId, lookId?: string): string | null {
  const eq = (shop.equip[cls] as Record<string, unknown> | undefined) ?? {};
  const loose = Object.entries(eq).some(([slot, v]) => slot !== 'look' && !!v);
  const look = lookId ?? (eq.look as string | undefined) ?? `look_${cls}_classic`;
  if (!lookId && loose) return null;
  const key = look === `look_${cls}_classic` ? `hero:hero_${cls}` : `hero:${look}`;
  return hasArt(key) ? key : null;
}

/** Ilustración con los pies en (x, feetY) y `height` px de alto (altura del recorte completo ≈ 700 px del lienzo original). */
export function heroArtImage(scene: Phaser.Scene, key: string, x: number, feetY: number, height: number, flip = false): Phaser.GameObjects.Image | null {
  const d = artEntry(key); const tk = artTex(key);
  if (!d || !d.w || !d.h || d.ax == null || d.ay == null || !scene.textures.exists(tk)) return null;
  const im = scene.add.image(x, feetY, tk).setOrigin(flip ? 1 - d.ax / d.w : d.ax / d.w, d.ay / d.h).setScale(height / 700);
  if (flip) im.setFlipX(true);
  return im;
}
